import type { User, Project, Conversation, Message } from "@shared/schema";

const API_BASE = "/api";

function getUserId(): number | null {
  const stored = localStorage.getItem("kyrosai_user_id");
  return stored ? Number(stored) : null;
}

function setUserId(id: number): void {
  localStorage.setItem("kyrosai_user_id", String(id));
}

function clearUserId(): void {
  localStorage.removeItem("kyrosai_user_id");
}

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const userId = getUserId();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(userId ? { "x-user-id": String(userId) } : {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...headers, ...(options?.headers || {}) },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(error.error || "Request failed");
  }

  return res.json();
}

// Auth
export async function login(username: string): Promise<{ user: User; defaultProject?: Project }> {
  const result = await fetchApi<{ user: User; defaultProject?: Project }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username }),
  });
  setUserId(result.user.id);
  return result;
}

export async function getMe(): Promise<User | null> {
  const userId = getUserId();
  if (!userId) return null;
  
  try {
    const result = await fetchApi<{ user: User }>("/auth/me");
    return result.user;
  } catch {
    clearUserId();
    return null;
  }
}

export function logout(): void {
  clearUserId();
}

export async function updateTheme(theme: string): Promise<User> {
  const result = await fetchApi<{ user: User }>("/auth/theme", {
    method: "PATCH",
    body: JSON.stringify({ theme }),
  });
  return result.user;
}

// Projects
export async function getProjects(): Promise<Project[]> {
  const result = await fetchApi<{ projects: Project[] }>("/projects");
  return result.projects;
}

export async function createProject(name: string): Promise<Project> {
  const result = await fetchApi<{ project: Project }>("/projects", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  return result.project;
}

export async function deleteProject(id: number): Promise<void> {
  await fetchApi(`/projects/${id}`, { method: "DELETE" });
}

// Conversations
export async function getConversations(projectId: number): Promise<Conversation[]> {
  const result = await fetchApi<{ conversations: Conversation[] }>(`/projects/${projectId}/conversations`);
  return result.conversations;
}

export async function createConversation(projectId: number, title?: string): Promise<Conversation> {
  const result = await fetchApi<{ conversation: Conversation }>("/conversations", {
    method: "POST",
    body: JSON.stringify({ projectId, title }),
  });
  return result.conversation;
}

export async function updateConversationTitle(id: number, title: string): Promise<Conversation> {
  const result = await fetchApi<{ conversation: Conversation }>(`/conversations/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
  return result.conversation;
}

export async function deleteConversation(id: number): Promise<void> {
  await fetchApi(`/conversations/${id}`, { method: "DELETE" });
}

// Messages
export async function getMessages(conversationId: number): Promise<Message[]> {
  const result = await fetchApi<{ messages: Message[] }>(`/conversations/${conversationId}/messages`);
  return result.messages;
}

export interface CreateMessageOptions {
  routingBanner?: string;
  isImage?: boolean;
  imagePrompt?: string;
  imageUrl?: string;
  imageModel?: string;
  imageProvider?: string;
  fileName?: string;
  fileType?: string;
}

export async function createMessage(
  conversationId: number,
  role: "user" | "assistant",
  content: string,
  options?: CreateMessageOptions
): Promise<Message> {
  const result = await fetchApi<{ message: Message }>("/messages", {
    method: "POST",
    body: JSON.stringify({ conversationId, role, content, ...options }),
  });
  return result.message;
}

export async function updateMessage(id: number, content: string): Promise<Message> {
  const result = await fetchApi<{ message: Message }>(`/messages/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ content }),
  });
  return result.message;
}
