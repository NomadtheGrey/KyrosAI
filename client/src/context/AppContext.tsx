import { createContext, useContext, useReducer, useEffect, useState, type ReactNode } from "react";
import type { User, Project, Conversation, Message, ThemeId } from "@shared/schema";
import * as api from "@/lib/api";

type AddMessageOptions = {
  routingBanner?: string;
  isImage?: boolean;
  imagePrompt?: string;
  imageUrl?: string;
  imageModel?: string;
  imageProvider?: string;
  fileName?: string;
  fileType?: string;
};

interface AppState {
  user: User | null;
  projects: Project[];
  conversations: Conversation[];
  messages: Message[];
  currentProjectId: number | null;
  currentConversationId: number | null;
  theme: ThemeId;
  isLoading: boolean;
}

type Action =
  | { type: "SET_USER"; user: User | null }
  | { type: "SET_LOADING"; loading: boolean }
  | { type: "LOGOUT" }
  | { type: "SET_THEME"; theme: ThemeId }
  | { type: "SET_PROJECTS"; projects: Project[] }
  | { type: "ADD_PROJECT"; project: Project }
  | { type: "DELETE_PROJECT"; projectId: number }
  | { type: "SET_CURRENT_PROJECT"; projectId: number | null }
  | { type: "SET_CONVERSATIONS"; conversations: Conversation[] }
  | { type: "ADD_CONVERSATION"; conversation: Conversation }
  | { type: "DELETE_CONVERSATION"; conversationId: number }
  | { type: "UPDATE_CONVERSATION_TITLE"; conversationId: number; title: string }
  | { type: "SET_CURRENT_CONVERSATION"; conversationId: number | null }
  | { type: "SET_MESSAGES"; messages: Message[] }
  | { type: "ADD_MESSAGE"; message: Message }
  | { type: "UPDATE_MESSAGE"; messageId: number; content: string };

const defaultState: AppState = {
  user: null,
  projects: [],
  conversations: [],
  messages: [],
  currentProjectId: null,
  currentConversationId: null,
  theme: "midnight-black",
  isLoading: true,
};

function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "SET_USER":
      return { 
        ...state, 
        user: action.user,
        theme: (action.user?.theme as ThemeId) || state.theme
      };
    case "SET_LOADING":
      return { ...state, isLoading: action.loading };
    case "LOGOUT":
      return {
        ...defaultState,
        isLoading: false,
      };
    case "SET_THEME":
      return {
        ...state,
        theme: action.theme,
        user: state.user ? { ...state.user, theme: action.theme } : null,
      };
    case "SET_PROJECTS":
      return { ...state, projects: action.projects };
    case "ADD_PROJECT":
      return { ...state, projects: [...state.projects, action.project] };
    case "DELETE_PROJECT":
      return {
        ...state,
        projects: state.projects.filter(p => p.id !== action.projectId),
        conversations: state.conversations.filter(c => c.projectId !== action.projectId),
        currentProjectId: state.currentProjectId === action.projectId ? null : state.currentProjectId,
        currentConversationId: state.currentProjectId === action.projectId ? null : state.currentConversationId,
      };
    case "SET_CURRENT_PROJECT":
      return {
        ...state,
        currentProjectId: action.projectId,
        currentConversationId: null,
        messages: [],
      };
    case "SET_CONVERSATIONS":
      return { ...state, conversations: action.conversations };
    case "ADD_CONVERSATION":
      return { ...state, conversations: [...state.conversations, action.conversation] };
    case "DELETE_CONVERSATION":
      return {
        ...state,
        conversations: state.conversations.filter(c => c.id !== action.conversationId),
        messages: state.messages.filter(m => m.conversationId !== action.conversationId),
        currentConversationId: state.currentConversationId === action.conversationId ? null : state.currentConversationId,
      };
    case "UPDATE_CONVERSATION_TITLE":
      return {
        ...state,
        conversations: state.conversations.map(c =>
          c.id === action.conversationId ? { ...c, title: action.title, updatedAt: Math.floor(Date.now() / 1000) } : c
        ),
      };
    case "SET_CURRENT_CONVERSATION":
      return { ...state, currentConversationId: action.conversationId };
    case "SET_MESSAGES":
      return { ...state, messages: action.messages };
    case "ADD_MESSAGE":
      return {
        ...state,
        messages: [...state.messages, action.message],
        conversations: state.conversations.map(c =>
          c.id === action.message.conversationId ? { ...c, updatedAt: Math.floor(Date.now() / 1000) } : c
        ),
      };
    case "UPDATE_MESSAGE":
      return {
        ...state,
        messages: state.messages.map(m =>
          m.id === action.messageId ? { ...m, content: action.content } : m
        ),
      };
    default:
      return state;
  }
}

interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  login: (username: string) => Promise<void>;
  logout: () => void;
  setTheme: (theme: ThemeId) => void;
  addProject: (name: string) => Promise<Project>;
  deleteProject: (projectId: number) => Promise<void>;
  selectProject: (projectId: number | null) => Promise<void>;
  addConversation: (projectId: number, title?: string) => Promise<Conversation>;
  deleteConversation: (conversationId: number) => Promise<void>;
  updateConversationTitle: (conversationId: number, title: string) => Promise<void>;
  selectConversation: (conversationId: number | null) => Promise<void>;
  addMessage: (conversationId: number, role: "user" | "assistant", content: string, options?: AddMessageOptions) => Promise<Message>;
  updateMessage: (messageId: number, content: string) => Promise<void>;
  updateMessageLocal: (messageId: number, content: string) => void;
  getCurrentMessages: () => Message[];
  getCurrentConversation: () => Conversation | undefined;
  getProjectConversations: (projectId: number) => Conversation[];
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, defaultState);

  // Load user on mount
  useEffect(() => {
    const loadUser = async () => {
      try {
        const user = await api.getMe();
        if (user) {
          dispatch({ type: "SET_USER", user });
          const projects = await api.getProjects();
          dispatch({ type: "SET_PROJECTS", projects });
          if (projects.length > 0) {
            dispatch({ type: "SET_CURRENT_PROJECT", projectId: projects[0].id });
            const conversations = await api.getConversations(projects[0].id);
            dispatch({ type: "SET_CONVERSATIONS", conversations });
          }
        }
      } catch (error) {
        console.error("Failed to load user:", error);
      } finally {
        dispatch({ type: "SET_LOADING", loading: false });
      }
    };
    loadUser();
  }, []);

  // Apply theme class to document
  useEffect(() => {
    const root = document.documentElement;
    root.classList.forEach(cls => {
      if (cls.startsWith("theme-")) {
        root.classList.remove(cls);
      }
    });
    root.classList.add(`theme-${state.theme}`);
    
    if (state.theme === "minimal-white") {
      root.classList.remove("dark");
    } else {
      root.classList.add("dark");
    }
  }, [state.theme]);

  const login = async (username: string) => {
    const result = await api.login(username);
    dispatch({ type: "SET_USER", user: result.user });
    
    if (result.defaultProject) {
      dispatch({ type: "SET_PROJECTS", projects: [result.defaultProject] });
      dispatch({ type: "SET_CURRENT_PROJECT", projectId: result.defaultProject.id });
    } else {
      const projects = await api.getProjects();
      dispatch({ type: "SET_PROJECTS", projects });
      if (projects.length > 0) {
        dispatch({ type: "SET_CURRENT_PROJECT", projectId: projects[0].id });
        const conversations = await api.getConversations(projects[0].id);
        dispatch({ type: "SET_CONVERSATIONS", conversations });
      }
    }
  };

  const logout = () => {
    api.logout();
    dispatch({ type: "LOGOUT" });
  };

  const setTheme = async (theme: ThemeId) => {
    dispatch({ type: "SET_THEME", theme });
    if (state.user) {
      await api.updateTheme(theme);
    }
  };

  const addProject = async (name: string): Promise<Project> => {
    const project = await api.createProject(name);
    dispatch({ type: "ADD_PROJECT", project });
    return project;
  };

  const deleteProject = async (projectId: number) => {
    await api.deleteProject(projectId);
    dispatch({ type: "DELETE_PROJECT", projectId });
  };

  const selectProject = async (projectId: number | null) => {
    dispatch({ type: "SET_CURRENT_PROJECT", projectId });
    if (projectId) {
      const conversations = await api.getConversations(projectId);
      dispatch({ type: "SET_CONVERSATIONS", conversations });
    } else {
      dispatch({ type: "SET_CONVERSATIONS", conversations: [] });
    }
  };

  const addConversation = async (projectId: number, title = "New Chat"): Promise<Conversation> => {
    const conversation = await api.createConversation(projectId, title);
    dispatch({ type: "ADD_CONVERSATION", conversation });
    dispatch({ type: "SET_CURRENT_CONVERSATION", conversationId: conversation.id });
    dispatch({ type: "SET_MESSAGES", messages: [] });
    return conversation;
  };

  const deleteConversation = async (conversationId: number) => {
    await api.deleteConversation(conversationId);
    dispatch({ type: "DELETE_CONVERSATION", conversationId });
  };

  const updateConversationTitle = async (conversationId: number, title: string) => {
    await api.updateConversationTitle(conversationId, title);
    dispatch({ type: "UPDATE_CONVERSATION_TITLE", conversationId, title });
  };

  const selectConversation = async (conversationId: number | null) => {
    dispatch({ type: "SET_CURRENT_CONVERSATION", conversationId });
    if (conversationId) {
      const messages = await api.getMessages(conversationId);
      dispatch({ type: "SET_MESSAGES", messages });
    } else {
      dispatch({ type: "SET_MESSAGES", messages: [] });
    }
  };

  const addMessage = async (
    conversationId: number, 
    role: "user" | "assistant", 
    content: string, 
    options?: AddMessageOptions
  ): Promise<Message> => {
    const message = await api.createMessage(conversationId, role, content, options);
    dispatch({ type: "ADD_MESSAGE", message });
    return message;
  };

  const updateMessage = async (messageId: number, content: string) => {
    await api.updateMessage(messageId, content);
    dispatch({ type: "UPDATE_MESSAGE", messageId, content });
  };

  // Local-only update for streaming - no API call, just updates React state
  const updateMessageLocal = (messageId: number, content: string) => {
    dispatch({ type: "UPDATE_MESSAGE", messageId, content });
  };

  const getCurrentMessages = (): Message[] => {
    if (!state.currentConversationId) return [];
    return state.messages
      .filter(m => m.conversationId === state.currentConversationId)
      .sort((a, b) => a.timestamp - b.timestamp);
  };

  const getCurrentConversation = (): Conversation | undefined => {
    if (!state.currentConversationId) return undefined;
    return state.conversations.find(c => c.id === state.currentConversationId);
  };

  const getProjectConversations = (projectId: number): Conversation[] => {
    return state.conversations
      .filter(c => c.projectId === projectId)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  };

  return (
    <AppContext.Provider
      value={{
        state,
        dispatch,
        login,
        logout,
        setTheme,
        addProject,
        deleteProject,
        selectProject,
        addConversation,
        deleteConversation,
        updateConversationTitle,
        selectConversation,
        addMessage,
        updateMessage,
        updateMessageLocal,
        getCurrentMessages,
        getCurrentConversation,
        getProjectConversations,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
