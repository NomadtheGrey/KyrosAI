// KyrosAI shared types.
//
// This used to be the Drizzle + Postgres schema. The Express server and
// the database are gone (Cloudflare Workers + one Durable Object now hold
// the state — see worker/store-do.ts), so this file is plain TypeScript
// types plus the THEMES constant. The shapes are unchanged: the client
// and the Worker both speak the same { user, project, conversation,
// message, attachment } JSON the old /api/* routes returned, so neither
// side needed to change what it sends or expects.

// Theme definitions
export const THEMES = [
  { id: "midnight-black", name: "Midnight Black", preview: ["#0a0a0a", "#1a1a2e", "#16213e"] },
  { id: "grok-purple", name: "Grok Purple", preview: ["#0d0d1a", "#1a1a3e", "#6b21a8"] },
  { id: "claude-gray", name: "Claude Gray", preview: ["#1a1a1a", "#2d2d2d", "#f97316"] },
  { id: "emerald-night", name: "Emerald Night", preview: ["#0a1f1a", "#0d3d2e", "#10b981"] },
  { id: "retro-neon", name: "Retro Neon", preview: ["#0a0a0f", "#1a0a2e", "#f43f5e"] },
  { id: "ocean-deep", name: "Ocean Deep", preview: ["#0a1628", "#0f2847", "#06b6d4"] },
  { id: "forest-calm", name: "Forest Calm", preview: ["#1a1f16", "#2d3a24", "#84cc16"] },
  { id: "sunset-glow", name: "Sunset Glow", preview: ["#1a1410", "#2d221a", "#fb923c"] },
  { id: "minimal-white", name: "Minimal White", preview: ["#ffffff", "#f5f5f5", "#3b82f6"] },
  { id: "solarized-dark", name: "Solarized Dark", preview: ["#002b36", "#073642", "#b58900"] },
  { id: "dracula", name: "Dracula", preview: ["#282a36", "#44475a", "#bd93f9"] },
  { id: "nord", name: "Nord", preview: ["#2e3440", "#3b4252", "#88c0d0"] },
] as const;

export type ThemeId = typeof THEMES[number]["id"];

// Row shapes — identical to the old Postgres tables, ids still numeric
// serials (the Durable Object mints them from a counter; see
// worker/store-do.ts). Timestamps are seconds since epoch, as before.
export interface User {
  id: number;
  username: string;
  theme: string;
  createdAt: number;
}

export interface Project {
  id: number;
  userId: number;
  name: string;
  createdAt: number;
}

export interface Conversation {
  id: number;
  projectId: number;
  title: string;
  createdAt: number;
  updatedAt: number;
}

export interface Message {
  id: number;
  conversationId: number;
  role: string;
  content: string;
  timestamp: number;
  routingBanner: string | null;
  isImage: boolean;
  imagePrompt: string | null;
  imageUrl: string | null;
  imageModel: string | null;
  imageProvider: string | null;
  fileName: string | null;
  fileType: string | null;
}

export interface ProjectAttachment {
  id: number;
  projectId: number;
  name: string;
  type: string; // 'text', 'image', 'instruction'
  content: string; // text content or base64 for images
  createdAt: number;
}

export type InsertUser = Omit<User, "id">;
export type InsertProject = Omit<Project, "id">;
export type InsertConversation = Omit<Conversation, "id">;
export type InsertMessage = Omit<Message, "id">;
export type InsertProjectAttachment = Omit<ProjectAttachment, "id">;

// App state for frontend (using string IDs for compatibility)
export interface AppState {
  user: User | null;
  projects: Project[];
  conversations: Conversation[];
  messages: Message[];
  currentProjectId: number | null;
  currentConversationId: number | null;
  theme: ThemeId;
}
