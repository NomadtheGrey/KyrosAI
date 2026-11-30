// KyrosAIStore — the one Durable Object for the whole app.
//
// The old backend was Postgres via Drizzle; this object holds the same
// rows as JSON: users, projects, conversations, messages, project
// attachments. One instance serves every user (idFromName("kyrosai-store")).
// Data volume is tiny — a handful of users, chat histories — and the DO
// handles one request at a time, so a save is read-modify-write inside
// one object and two tabs cannot clobber each other.
//
// Chunked values: a message's imageUrl or an attachment's content can be
// a base64 data URL of a megabyte or more, so any value over 100KB is
// split into 100KB chunks under `<key>/chunk/<n>` with a `<key>/__chunks`
// manifest holding the count. All reads/writes go through getValue /
// putValue / deleteValue so callers never see the chunking.

import { DurableObject } from "cloudflare:workers";
import type {
  Conversation,
  InsertConversation,
  InsertMessage,
  InsertProject,
  InsertProjectAttachment,
  InsertUser,
  Message,
  Project,
  ProjectAttachment,
  User,
} from "../shared/schema";

const CHUNK_SIZE = 100_000; // chars per chunk

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

interface Counters {
  user: number;
  project: number;
  conversation: number;
  message: number;
  attachment: number;
}

export class KyrosAIStore extends DurableObject {
  // ---- chunked storage helpers ----

  private async getValue<T>(key: string): Promise<T | undefined> {
    const chunks = await this.ctx.storage.get<number>(`${key}/__chunks`);
    if (chunks !== undefined) {
      let text = "";
      for (let i = 0; i < chunks; i++) {
        text += (await this.ctx.storage.get<string>(`${key}/chunk/${i}`)) ?? "";
      }
      return JSON.parse(text) as T;
    }
    return this.ctx.storage.get<T>(key);
  }

  private async putValue(key: string, value: unknown): Promise<void> {
    const text = JSON.stringify(value);
    const oldChunks = await this.ctx.storage.get<number>(`${key}/__chunks`);
    if (text.length <= CHUNK_SIZE) {
      if (oldChunks !== undefined) {
        for (let i = 0; i < oldChunks; i++) {
          await this.ctx.storage.delete(`${key}/chunk/${i}`);
        }
        await this.ctx.storage.delete(`${key}/__chunks`);
      }
      await this.ctx.storage.put(key, value);
      return;
    }
    const count = Math.ceil(text.length / CHUNK_SIZE);
    for (let i = 0; i < count; i++) {
      await this.ctx.storage.put(`${key}/chunk/${i}`, text.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
    }
    await this.ctx.storage.put(`${key}/__chunks`, count);
    // Drop any stale chunks past the new count, and the plain value.
    if (oldChunks !== undefined && oldChunks > count) {
      for (let i = count; i < oldChunks; i++) {
        await this.ctx.storage.delete(`${key}/chunk/${i}`);
      }
    }
    await this.ctx.storage.delete(key);
  }

  private async deleteValue(key: string): Promise<void> {
    const chunks = await this.ctx.storage.get<number>(`${key}/__chunks`);
    if (chunks !== undefined) {
      for (let i = 0; i < chunks; i++) {
        await this.ctx.storage.delete(`${key}/chunk/${i}`);
      }
      await this.ctx.storage.delete(`${key}/__chunks`);
    }
    await this.ctx.storage.delete(key);
  }

  // List every value under a prefix, reassembled, skipping chunk parts.
  private async listValues<T>(prefix: string): Promise<T[]> {
    const listed = await this.ctx.storage.list({ prefix });
    const out: T[] = [];
    for (const [key, value] of listed) {
      if (key.includes("/chunk/") || key.endsWith("/__chunks")) continue;
      if (typeof value === "number") continue; // a manifest, not a row
      out.push(value as T);
    }
    // Rows stored chunked don't appear as plain values — reassemble them.
    // A chunked row's manifest key is `<key>/__chunks`; recover the row key.
    const manifests = Array.from(listed.keys()).filter((k) => k.endsWith("/__chunks"));
    for (const m of manifests) {
      const rowKey = m.slice(0, -"/__chunks".length);
      const row = await this.getValue<T>(rowKey);
      if (row !== undefined) out.push(row);
    }
    return out;
  }

  private async nextId(kind: keyof Counters): Promise<number> {
    const counters = (await this.ctx.storage.get<Counters>("counters")) ?? {
      user: 0,
      project: 0,
      conversation: 0,
      message: 0,
      attachment: 0,
    };
    counters[kind] += 1;
    await this.ctx.storage.put("counters", counters);
    return counters[kind];
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const storage = this.ctx.storage;

    let body: any = null;
    if (method === "POST" || method === "PATCH") {
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON" }, 400);
      }
    }

    const num = (v: string | null): number => Number(v);

    // ---- Users ----

    // Find-or-create by username; new users get a default project, exactly
    // like the old /api/auth/login.
    if (path === "/store/login" && method === "POST") {
      const username = String(body?.username ?? "");
      if (!username) return json({ error: "Username is required" }, 400);
      let user = await this.getValue<User>(`user/by-name/${username}`);
      if (!user) {
        const id = await this.nextId("user");
        user = {
          id,
          username,
          theme: "midnight-black",
          createdAt: nowSec(),
        };
        await this.putValue(`user/by-name/${username}`, user);
        await this.putValue(`user/${id}`, user);
        const projectId = await this.nextId("project");
        const project: Project = {
          id: projectId,
          userId: id,
          name: "My First Project",
          createdAt: nowSec(),
        };
        await this.putValue(`project/${projectId}`, project);
        return json({ user, defaultProject: project });
      }
      return json({ user });
    }

    if (path === "/store/me" && method === "GET") {
      const user = await this.getValue<User>(`user/${num(url.searchParams.get("userId"))}`);
      if (!user) return json({ error: "User not found" }, 404);
      return json({ user });
    }

    if (path === "/store/theme" && method === "PATCH") {
      const userId = num(String(body?.userId ?? ""));
      const user = await this.getValue<User>(`user/${userId}`);
      if (!user) return json({ error: "User not found" }, 404);
      user.theme = String(body?.theme ?? user.theme);
      await this.putValue(`user/${userId}`, user);
      await this.putValue(`user/by-name/${user.username}`, user);
      return json({ user });
    }

    // ---- Projects ----

    if (path === "/store/projects" && method === "GET") {
      const userId = num(url.searchParams.get("userId"));
      const all = await this.listValues<Project>("project/");
      return json({ projects: all.filter((p) => p.userId === userId).sort((a, b) => b.createdAt - a.createdAt) });
    }

    if (path === "/store/projects" && method === "POST") {
      const insert = body as InsertProject;
      const id = await this.nextId("project");
      const project: Project = {
        id,
        userId: insert.userId,
        name: insert.name,
        createdAt: insert.createdAt ?? nowSec(),
      };
      await this.putValue(`project/${id}`, project);
      return json({ project });
    }

    const projectMatch = path.match(/^\/store\/projects\/(\d+)$/);
    if (projectMatch && method === "DELETE") {
      const projectId = num(projectMatch[1]);
      // Cascade, like the old storage.deleteProject: conversations and
      // their messages, then attachments, then the project itself.
      const convos = await this.listValues<Conversation>("conversation/");
      for (const convo of convos.filter((c) => c.projectId === projectId)) {
        const msgs = await this.listValues<Message>("message/");
        for (const m of msgs.filter((x) => x.conversationId === convo.id)) {
          await this.deleteValue(`message/${m.id}`);
        }
        await this.deleteValue(`conversation/${convo.id}`);
      }
      const atts = await this.listValues<ProjectAttachment>("attachment/");
      for (const a of atts.filter((x) => x.projectId === projectId)) {
        await this.deleteValue(`attachment/${a.id}`);
      }
      await this.deleteValue(`project/${projectId}`);
      return json({ success: true });
    }

    // ---- Project attachments ----

    const attListMatch = path.match(/^\/store\/projects\/(\d+)\/attachments$/);
    if (attListMatch && method === "GET") {
      const projectId = num(attListMatch[1]);
      const all = await this.listValues<ProjectAttachment>("attachment/");
      return json({
        attachments: all.filter((a) => a.projectId === projectId).sort((a, b) => b.createdAt - a.createdAt),
      });
    }

    if (attListMatch && method === "POST") {
      const projectId = num(attListMatch[1]);
      const input = body as InsertProjectAttachment;
      if (!input?.name || !input?.type || input?.content === undefined) {
        return json({ error: "Invalid attachment data" }, 400);
      }
      const id = await this.nextId("attachment");
      const attachment: ProjectAttachment = {
        id,
        projectId,
        name: input.name,
        type: input.type,
        content: input.content,
        createdAt: nowSec(),
      };
      await this.putValue(`attachment/${id}`, attachment);
      return json({ attachment });
    }

    const attMatch = path.match(/^\/store\/attachments\/(\d+)$/);
    if (attMatch && method === "DELETE") {
      await this.deleteValue(`attachment/${num(attMatch[1])}`);
      return json({ success: true });
    }

    // ---- Conversations ----

    const convoListMatch = path.match(/^\/store\/projects\/(\d+)\/conversations$/);
    if (convoListMatch && method === "GET") {
      const projectId = num(convoListMatch[1]);
      const all = await this.listValues<Conversation>("conversation/");
      return json({
        conversations: all.filter((c) => c.projectId === projectId).sort((a, b) => b.updatedAt - a.updatedAt),
      });
    }

    if (path === "/store/conversations" && method === "POST") {
      const insert = body as InsertConversation;
      const id = await this.nextId("conversation");
      const conversation: Conversation = {
        id,
        projectId: insert.projectId,
        title: insert.title || "New Chat",
        createdAt: insert.createdAt ?? nowSec(),
        updatedAt: insert.updatedAt ?? nowSec(),
      };
      await this.putValue(`conversation/${id}`, conversation);
      return json({ conversation });
    }

    const convoMatch = path.match(/^\/store\/conversations\/(\d+)$/);
    if (convoMatch && method === "PATCH") {
      const id = num(convoMatch[1]);
      const convo = await this.getValue<Conversation>(`conversation/${id}`);
      if (!convo) return json({ error: "Conversation not found" }, 404);
      if (body?.title !== undefined) convo.title = body.title;
      convo.updatedAt = nowSec();
      await this.putValue(`conversation/${id}`, convo);
      return json({ conversation: convo });
    }

    if (convoMatch && method === "DELETE") {
      const id = num(convoMatch[1]);
      const msgs = await this.listValues<Message>("message/");
      for (const m of msgs.filter((x) => x.conversationId === id)) {
        await this.deleteValue(`message/${m.id}`);
      }
      await this.deleteValue(`conversation/${id}`);
      return json({ success: true });
    }

    // ---- Messages ----

    const msgListMatch = path.match(/^\/store\/conversations\/(\d+)\/messages$/);
    if (msgListMatch && method === "GET") {
      const conversationId = num(msgListMatch[1]);
      const all = await this.listValues<Message>("message/");
      return json({
        messages: all.filter((m) => m.conversationId === conversationId).sort((a, b) => a.timestamp - b.timestamp),
      });
    }

    if (path === "/store/messages" && method === "POST") {
      const insert = body as InsertMessage;
      const id = await this.nextId("message");
      const message: Message = {
        id,
        conversationId: insert.conversationId,
        role: insert.role,
        content: insert.content,
        timestamp: nowSec(),
        routingBanner: insert.routingBanner ?? null,
        isImage: insert.isImage ?? false,
        imagePrompt: insert.imagePrompt ?? null,
        imageUrl: insert.imageUrl ?? null,
        imageModel: insert.imageModel ?? null,
        imageProvider: insert.imageProvider ?? null,
        fileName: insert.fileName ?? null,
        fileType: insert.fileType ?? null,
      };
      await this.putValue(`message/${id}`, message);
      // Touch the conversation's updatedAt, like the old route did.
      const convo = await this.getValue<Conversation>(`conversation/${message.conversationId}`);
      if (convo) {
        convo.updatedAt = nowSec();
        await this.putValue(`conversation/${convo.id}`, convo);
      }
      return json({ message });
    }

    const msgMatch = path.match(/^\/store\/messages\/(\d+)$/);
    if (msgMatch && method === "PATCH") {
      const id = num(msgMatch[1]);
      const message = await this.getValue<Message>(`message/${id}`);
      if (!message) return json({ error: "Message not found" }, 404);
      message.content = String(body?.content ?? message.content);
      await this.putValue(`message/${id}`, message);
      return json({ message });
    }

    // ---- Pollinations runtime state ----
    // Models that claimed to be free but 402'd with balance left are
    // remembered here so the model list keeps showing them as Paid.
    // In Express this was a module-level Set (lost on every restart);
    // in the DO it survives deploys, which is strictly better.

    if (path === "/store/pollinations/confirmed-paid" && method === "GET") {
      const models = (await storage.get<string[]>("pollinations/confirmed-paid")) ?? [];
      return json({ models });
    }

    if (path === "/store/pollinations/confirmed-paid" && method === "POST") {
      const model = String(body?.model ?? "");
      if (!model) return json({ error: "Model is required" }, 400);
      const models = (await storage.get<string[]>("pollinations/confirmed-paid")) ?? [];
      if (!models.includes(model)) {
        models.push(model);
        await storage.put("pollinations/confirmed-paid", models);
      }
      return json({ models });
    }

    return json({ message: "Not Found" }, 404);
  }
}
