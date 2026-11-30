import { 
  users, projects, conversations, messages, projectAttachments,
  type User, type InsertUser,
  type Project, type InsertProject,
  type Conversation, type InsertConversation,
  type Message, type InsertMessage,
  type ProjectAttachment, type InsertProjectAttachment
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserTheme(id: number, theme: string): Promise<User | undefined>;
  
  // Projects
  getProject(id: number): Promise<Project | undefined>;
  getProjectsByUser(userId: number): Promise<Project[]>;
  createProject(project: InsertProject): Promise<Project>;
  deleteProject(id: number): Promise<void>;
  
  // Conversations
  getConversation(id: number): Promise<Conversation | undefined>;
  getConversationsByProject(projectId: number): Promise<Conversation[]>;
  createConversation(conversation: InsertConversation): Promise<Conversation>;
  updateConversation(id: number, updates: Partial<Conversation>): Promise<Conversation | undefined>;
  deleteConversation(id: number): Promise<void>;
  
  // Messages
  getMessage(id: number): Promise<Message | undefined>;
  getMessagesByConversation(conversationId: number): Promise<Message[]>;
  createMessage(message: InsertMessage): Promise<Message>;
  updateMessage(id: number, content: string): Promise<Message | undefined>;
  deleteMessage(id: number): Promise<void>;
  
  // Project Attachments
  getProjectAttachments(projectId: number): Promise<ProjectAttachment[]>;
  createProjectAttachment(attachment: InsertProjectAttachment): Promise<ProjectAttachment>;
  deleteProjectAttachment(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUserTheme(id: number, theme: string): Promise<User | undefined> {
    const [user] = await db.update(users).set({ theme }).where(eq(users.id, id)).returning();
    return user || undefined;
  }

  // Projects
  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project || undefined;
  }

  async getProjectsByUser(userId: number): Promise<Project[]> {
    return db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.createdAt));
  }

  async createProject(insertProject: InsertProject): Promise<Project> {
    const [project] = await db.insert(projects).values(insertProject).returning();
    return project;
  }

  async deleteProject(id: number): Promise<void> {
    // Delete all related conversations and messages first
    const projectConvos = await db.select().from(conversations).where(eq(conversations.projectId, id));
    for (const convo of projectConvos) {
      await db.delete(messages).where(eq(messages.conversationId, convo.id));
    }
    await db.delete(conversations).where(eq(conversations.projectId, id));
    // Delete project attachments
    await db.delete(projectAttachments).where(eq(projectAttachments.projectId, id));
    await db.delete(projects).where(eq(projects.id, id));
  }

  // Conversations
  async getConversation(id: number): Promise<Conversation | undefined> {
    const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
    return conversation || undefined;
  }

  async getConversationsByProject(projectId: number): Promise<Conversation[]> {
    return db.select().from(conversations).where(eq(conversations.projectId, projectId)).orderBy(desc(conversations.updatedAt));
  }

  async createConversation(insertConversation: InsertConversation): Promise<Conversation> {
    const [conversation] = await db.insert(conversations).values(insertConversation).returning();
    return conversation;
  }

  async updateConversation(id: number, updates: Partial<Conversation>): Promise<Conversation | undefined> {
    const { id: _, ...updateData } = updates as any;
    const [conversation] = await db.update(conversations).set(updateData).where(eq(conversations.id, id)).returning();
    return conversation || undefined;
  }

  async deleteConversation(id: number): Promise<void> {
    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));
  }

  // Messages
  async getMessage(id: number): Promise<Message | undefined> {
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message || undefined;
  }

  async getMessagesByConversation(conversationId: number): Promise<Message[]> {
    return db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.timestamp);
  }

  async createMessage(insertMessage: InsertMessage): Promise<Message> {
    const [message] = await db.insert(messages).values(insertMessage).returning();
    return message;
  }

  async updateMessage(id: number, content: string): Promise<Message | undefined> {
    const [message] = await db.update(messages).set({ content }).where(eq(messages.id, id)).returning();
    return message || undefined;
  }

  async deleteMessage(id: number): Promise<void> {
    await db.delete(messages).where(eq(messages.id, id));
  }

  // Project Attachments
  async getProjectAttachments(projectId: number): Promise<ProjectAttachment[]> {
    return db.select().from(projectAttachments).where(eq(projectAttachments.projectId, projectId)).orderBy(desc(projectAttachments.createdAt));
  }

  async createProjectAttachment(insertAttachment: InsertProjectAttachment): Promise<ProjectAttachment> {
    const [attachment] = await db.insert(projectAttachments).values(insertAttachment).returning();
    return attachment;
  }

  async deleteProjectAttachment(id: number): Promise<void> {
    await db.delete(projectAttachments).where(eq(projectAttachments.id, id));
  }
}

export const storage = new DatabaseStorage();
