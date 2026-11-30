import { pgTable, text, serial, integer, boolean, varchar } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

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

// Drizzle tables
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  theme: varchar("theme", { length: 50 }).notNull().default("midnight-black"),
  createdAt: integer("created_at").notNull(),
});

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  name: varchar("name", { length: 255 }).notNull(),
  createdAt: integer("created_at").notNull(),
});

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id),
  title: varchar("title", { length: 255 }).notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id),
  role: varchar("role", { length: 20 }).notNull(),
  content: text("content").notNull(),
  timestamp: integer("timestamp").notNull(),
  routingBanner: text("routing_banner"),
  isImage: boolean("is_image").default(false),
  imagePrompt: text("image_prompt"),
  imageUrl: text("image_url"),
  imageModel: varchar("image_model", { length: 100 }),
  imageProvider: varchar("image_provider", { length: 100 }),
  fileName: text("file_name"),
  fileType: text("file_type"),
});

export const projectAttachments = pgTable("project_attachments", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(), // 'text', 'image', 'instruction'
  content: text("content").notNull(), // text content or base64 for images
  createdAt: integer("created_at").notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  conversations: many(conversations),
  attachments: many(projectAttachments),
}));

export const projectAttachmentsRelations = relations(projectAttachments, ({ one }) => ({
  project: one(projects, {
    fields: [projectAttachments.projectId],
    references: [projects.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  project: one(projects, {
    fields: [conversations.projectId],
    references: [projects.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export const insertProjectSchema = createInsertSchema(projects).omit({ id: true });
export const insertConversationSchema = createInsertSchema(conversations).omit({ id: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true });
export const insertProjectAttachmentSchema = createInsertSchema(projectAttachments).omit({ id: true });

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Project = typeof projects.$inferSelect;
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type ProjectAttachment = typeof projectAttachments.$inferSelect;
export type InsertProjectAttachment = z.infer<typeof insertProjectAttachmentSchema>;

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
