// KyrosAI on Cloudflare Workers + Durable Objects.
//
// The Express + Postgres server is gone. This Worker answers the same
// /api/* routes the client already calls, with the same response shapes:
//   - auth / projects / conversations / messages / attachments live in
//     one KyrosAIStore Durable Object (see store-do.ts) — the client
//     (api.ts, relative /api, x-user-id header) is untouched.
//   - image providers (Pollinations, Airforce, Puter, HuggingFace) are
//     proxied from worker/images.ts, ported near-verbatim from the old
//     server/routes.ts including the 402 reclassification logic.
//   - Groq chat moved server-side: the client used to call api.groq.com
//     with VITE_GROQ_API_KEY in the bundle; it now calls /api/groq/*
//     and the key lives as the GROQ_API_KEY Worker secret (see groq.ts).
//   - anything that is not /api/* falls through to the asset binding,
//     which serves the built client with SPA fallback.
//
// Login is username-only by design (no password): find-or-create the
// user, hand back the numeric id, the client keeps it in localStorage
// and sends it as x-user-id — exactly as the old server did.
//
// Secrets (Worker secrets, set by Adam — never in the repo):
//   GROQ_API_KEY (required for chat), POLLINATIONS_API_KEY (required for
//   Pollinations images), AIRFORCE_API_KEY (optional). Puter.js needs no
//   key. Without keys the UI degrades to its needs-api-key states, as it
//   did on Replit.

import { groqChat, groqModels } from "./groq";
import {
  airforceGenerate,
  airforceModels,
  huggingfaceGenerate,
  huggingfaceStatus,
  pollinationsBalance,
  pollinationsGenerate,
  pollinationsModels,
  pollinationsProfile,
  puterModels,
} from "./images";

export { KyrosAIStore } from "./store-do";

interface Env {
  KYROS_AI_STORE: DurableObjectNamespace;
  ASSETS: Fetcher;
  GROQ_API_KEY?: string;
  POLLINATIONS_API_KEY?: string;
  AIRFORCE_API_KEY?: string;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function storeStub(env: Env): DurableObjectStub {
  return env.KYROS_AI_STORE.get(env.KYROS_AI_STORE.idFromName("kyrosai-store"));
}

async function storeCall(
  env: Env,
  path: string,
  method: string,
  body?: unknown,
): Promise<Response> {
  return storeStub(env).fetch(
    new Request(`http://do${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  );
}

// The DO returns its own Response; pass it straight through.
async function storeJson(env: Env, path: string, method: string, body?: unknown): Promise<Response> {
  return storeCall(env, path, method, body);
}

function userIdFrom(request: Request): number | null {
  const id = request.headers.get("x-user-id");
  if (!id) return null;
  const n = Number(id);
  return Number.isFinite(n) ? n : null;
}

function requireUserId(request: Request): number | Response {
  const userId = userIdFrom(request);
  if (userId === null) return json({ error: "Not authenticated" }, 401);
  return userId;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (!path.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    let body: any = null;
    if (method === "POST" || method === "PATCH") {
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON" }, 400);
      }
    }

    // ---- Auth ----

    if (path === "/api/auth/login" && method === "POST") {
      return storeJson(env, "/store/login", "POST", { username: body?.username });
    }

    if (path === "/api/auth/me" && method === "GET") {
      const userId = requireUserId(request);
      if (typeof userId !== "number") return userId;
      return storeJson(env, `/store/me?userId=${userId}`, "GET");
    }

    if (path === "/api/auth/theme" && method === "PATCH") {
      const userId = requireUserId(request);
      if (typeof userId !== "number") return userId;
      return storeJson(env, "/store/theme", "PATCH", { userId, theme: body?.theme });
    }

    // ---- Projects ----

    if (path === "/api/projects" && method === "GET") {
      const userId = requireUserId(request);
      if (typeof userId !== "number") return userId;
      return storeJson(env, `/store/projects?userId=${userId}`, "GET");
    }

    if (path === "/api/projects" && method === "POST") {
      const userId = requireUserId(request);
      if (typeof userId !== "number") return userId;
      return storeJson(env, "/store/projects", "POST", {
        userId,
        name: body?.name,
        createdAt: Math.floor(Date.now() / 1000),
      });
    }

    const projectDelete = path.match(/^\/api\/projects\/(\d+)$/);
    if (projectDelete && method === "DELETE") {
      const userId = requireUserId(request);
      if (typeof userId !== "number") return userId;
      return storeJson(env, `/store/projects/${projectDelete[1]}`, "DELETE");
    }

    // ---- Project attachments ----

    const attList = path.match(/^\/api\/projects\/(\d+)\/attachments$/);
    if (attList && method === "GET") {
      return storeJson(env, `/store/projects/${attList[1]}/attachments`, "GET");
    }

    if (attList && method === "POST") {
      return storeJson(env, `/store/projects/${attList[1]}/attachments`, "POST", body);
    }

    const attDelete = path.match(/^\/api\/attachments\/(\d+)$/);
    if (attDelete && method === "DELETE") {
      return storeJson(env, `/store/attachments/${attDelete[1]}`, "DELETE");
    }

    // ---- Conversations ----

    const convoList = path.match(/^\/api\/projects\/(\d+)\/conversations$/);
    if (convoList && method === "GET") {
      return storeJson(env, `/store/projects/${convoList[1]}/conversations`, "GET");
    }

    if (path === "/api/conversations" && method === "POST") {
      const now = Math.floor(Date.now() / 1000);
      return storeJson(env, "/store/conversations", "POST", {
        projectId: Number(body?.projectId),
        title: body?.title || "New Chat",
        createdAt: now,
        updatedAt: now,
      });
    }

    const convoOne = path.match(/^\/api\/conversations\/(\d+)$/);
    if (convoOne && method === "PATCH") {
      return storeJson(env, `/store/conversations/${convoOne[1]}`, "PATCH", { title: body?.title });
    }

    if (convoOne && method === "DELETE") {
      return storeJson(env, `/store/conversations/${convoOne[1]}`, "DELETE");
    }

    // ---- Messages ----

    const msgList = path.match(/^\/api\/conversations\/(\d+)\/messages$/);
    if (msgList && method === "GET") {
      return storeJson(env, `/store/conversations/${msgList[1]}/messages`, "GET");
    }

    if (path === "/api/messages" && method === "POST") {
      return storeJson(env, "/store/messages", "POST", body);
    }

    const msgOne = path.match(/^\/api\/messages\/(\d+)$/);
    if (msgOne && method === "PATCH") {
      return storeJson(env, `/store/messages/${msgOne[1]}`, "PATCH", { content: body?.content });
    }

    // ---- Groq (server-side proxy; key is a Worker secret) ----

    if (path === "/api/groq/models" && method === "GET") {
      return groqModels(env.GROQ_API_KEY);
    }

    if (path === "/api/groq/chat/completions" && method === "POST") {
      return groqChat(env.GROQ_API_KEY, request);
    }

    // ---- Image providers ----

    if (path === "/api/image/pollinations/models" && method === "GET") {
      return pollinationsModels((p, m, b) => storeCall(env, p, m, b));
    }
    if (path === "/api/image/pollinations/balance" && method === "GET") {
      return pollinationsBalance(env);
    }
    if (path === "/api/image/pollinations/profile" && method === "GET") {
      return pollinationsProfile(env);
    }
    if (path === "/api/image/pollinations" && method === "POST") {
      return pollinationsGenerate(env, (p, m, b) => storeCall(env, p, m, b), body);
    }

    if (path === "/api/image/airforce/models" && method === "GET") {
      return airforceModels(env);
    }
    if (path === "/api/image/airforce" && method === "POST") {
      return airforceGenerate(env, body);
    }

    if (path === "/api/image/puter/models" && method === "GET") {
      return puterModels();
    }

    if (path === "/api/image/huggingface" && method === "POST") {
      return huggingfaceGenerate();
    }
    if (path === "/api/image/huggingface/status" && method === "GET") {
      return huggingfaceStatus();
    }

    return json({ error: "Not Found" }, 404);
  },
};
