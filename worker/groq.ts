// Groq, server-side.
//
// On Replit the client called api.groq.com directly with
// VITE_GROQ_API_KEY baked into the bundle — anyone opening devtools
// could read the key. Here the key lives as the GROQ_API_KEY Worker
// secret and the client talks to /api/groq/* instead; groqAI.ts was
// pointed at these endpoints and nothing else about the chat flow
// changed — same token stream, same fallback loop, same model list
// handling (live list with the hardcoded fallbacks when the key is
// missing or the fetch fails).
//
// GET  /api/groq/models — Groq's model list, or the two fallback models
//      when no key is configured (the client already knows what to do
//      with those).
// POST /api/groq/chat/completions — request body forwarded to Groq
//      as-is, response stream passed straight back to the client.

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// The same hardcoded fallbacks the client used, in Groq's raw list
// shape so the client maps them the same way it maps a live list.
const FALLBACK_MODELS = [
  { id: "llama-3.3-70b-versatile", context_window: 128000, owned_by: "groq" },
  { id: "llama-3.1-8b-instant", context_window: 128000, owned_by: "groq" },
];

export async function groqModels(apiKey: string | undefined): Promise<Response> {
  if (!apiKey) {
    return json({ data: FALLBACK_MODELS, keyConfigured: false });
  }
  try {
    const response = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      console.warn("[Groq] Models fetch failed, using fallback");
      return json({ data: FALLBACK_MODELS, keyConfigured: true });
    }
    const data = (await response.json()) as { data?: unknown[] };
    const models = Array.isArray(data.data) ? data.data : FALLBACK_MODELS;
    return json({ data: models.length > 0 ? models : FALLBACK_MODELS, keyConfigured: true });
  } catch (err) {
    console.warn("[Groq] Models fetch error:", err);
    return json({ data: FALLBACK_MODELS, keyConfigured: true });
  }
}

export async function groqChat(apiKey: string | undefined, request: Request): Promise<Response> {
  if (!apiKey) {
    return json(
      {
        error: "Groq API key is not configured. Add GROQ_API_KEY as a Worker secret to enable chat.",
      },
      503,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  // Pass Groq's answer straight through — error or SSE stream alike.
  // The client already parses the error codes (decommissioned, 429, 413)
  // and the SSE tokens from the body, so nothing is reinterpreted here.
  const headers = new Headers();
  const contentType = response.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  headers.set("cache-control", "no-cache");
  return new Response(response.body, { status: response.status, headers });
}
