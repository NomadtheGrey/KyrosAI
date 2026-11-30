import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeSelector } from "./ThemeSelector";
import { ProjectAttachments } from "./ProjectAttachments";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sparkles,
  Plus,
  MessageSquare,
  FolderOpen,
  MoreHorizontal,
  Trash2,
  Edit2,
  LogOut,
  ChevronDown,
  User,
  Info,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export function ChatSidebar() {
  const { 
    state, 
    logout,
    addProject, 
    deleteProject, 
    selectProject, 
    addConversation, 
    deleteConversation,
    updateConversationTitle,
    selectConversation,
    getProjectConversations 
  } = useApp();

  const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [editingConversationId, setEditingConversationId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [isCreditsDialogOpen, setIsCreditsDialogOpen] = useState(false);

  const currentProject = state.projects.find(p => p.id === state.currentProjectId);
  const conversations = state.currentProjectId 
    ? getProjectConversations(state.currentProjectId) 
    : [];

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return;
    const project = await addProject(newProjectName.trim());
    await selectProject(project.id);
    setNewProjectName("");
    setIsNewProjectDialogOpen(false);
  };

  const handleNewChat = async () => {
    if (state.currentProjectId) {
      await addConversation(state.currentProjectId, "New Chat");
    }
  };

  const handleStartEditTitle = (conversationId: number, currentTitle: string) => {
    setEditingConversationId(conversationId);
    setEditingTitle(currentTitle);
  };

  const handleSaveTitle = async () => {
    if (editingConversationId && editingTitle.trim()) {
      await updateConversationTitle(editingConversationId, editingTitle.trim());
    }
    setEditingConversationId(null);
    setEditingTitle("");
  };

  return (
    <>
      <Sidebar>
        <SidebarHeader className="border-b border-sidebar-border px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-primary" />
            </div>
            <span className="font-semibold text-lg">NexusAI</span>
          </div>
        </SidebarHeader>

        <SidebarContent className="scrollbar-thin">
          {/* Project Selector */}
          <SidebarGroup>
            <SidebarGroupLabel className="px-2 text-xs text-muted-foreground">
              Project
            </SidebarGroupLabel>
            <SidebarGroupContent className="px-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    data-testid="button-project-selector"
                    className="w-full justify-between h-10 px-3"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FolderOpen className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {currentProject?.name || "Select Project"}
                      </span>
                    </span>
                    <ChevronDown className="w-4 h-4 shrink-0 opacity-50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="start">
                  {state.projects.map((project) => (
                    <DropdownMenuItem
                      key={project.id}
                      data-testid={`menu-item-project-${project.id}`}
                      onClick={() => selectProject(project.id)}
                      className="flex items-center justify-between"
                    >
                      <span className="truncate">{project.name}</span>
                      {project.id === state.currentProjectId && (
                        <div className="w-2 h-2 rounded-full bg-primary" />
                      )}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={() => setIsNewProjectDialogOpen(true)}
                    data-testid="button-new-project"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    New Project
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* New Chat Button */}
          {state.currentProjectId && (
            <div className="px-4 py-2">
              <Button
                onClick={handleNewChat}
                data-testid="button-new-chat"
                className="w-full gap-2"
                size="default"
              >
                <Plus className="w-4 h-4" />
                New Chat
              </Button>
            </div>
          )}

          {/* Project Attachments */}
          {state.currentProjectId && (
            <SidebarGroup>
              <ProjectAttachments projectId={state.currentProjectId} />
            </SidebarGroup>
          )}

          {/* Conversations List */}
          <SidebarGroup className="flex-1 min-h-0">
            <SidebarGroupLabel className="px-4 text-xs text-muted-foreground">
              Conversations
            </SidebarGroupLabel>
            <SidebarGroupContent className="overflow-y-auto">
              <SidebarMenu className="px-2">
                  {conversations.length === 0 ? (
                    <div className="px-2 py-8 text-center">
                      <MessageSquare className="w-8 h-8 mx-auto mb-2 text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        No conversations yet
                      </p>
                      <p className="text-xs text-muted-foreground/60 mt-1">
                        Start a new chat to begin
                      </p>
                    </div>
                  ) : (
                    conversations.map((conversation) => (
                      <li key={conversation.id} className="w-full overflow-hidden">
                        {editingConversationId === conversation.id ? (
                          <div className="px-2 py-1">
                            <Input
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onBlur={handleSaveTitle}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSaveTitle();
                                if (e.key === "Escape") {
                                  setEditingConversationId(null);
                                  setEditingTitle("");
                                }
                              }}
                              className="h-8 text-sm"
                              autoFocus
                              data-testid={`input-conversation-title-${conversation.id}`}
                            />
                          </div>
                        ) : (
                          <div 
                            className={`flex items-center gap-1 mx-1 my-1 rounded-md overflow-hidden ${
                              state.currentConversationId === conversation.id 
                                ? 'bg-sidebar-accent' 
                                : 'hover:bg-sidebar-accent/50'
                            }`}
                          >
                            {/* Clickable conversation area */}
                            <button
                              className="flex items-center gap-2 px-2 py-2 min-w-0 flex-1 text-left overflow-hidden"
                              onClick={() => selectConversation(conversation.id)}
                              data-testid={`button-conversation-${conversation.id}`}
                            >
                              <MessageSquare className="w-4 h-4 shrink-0 text-sidebar-foreground" />
                              <div className="min-w-0 flex-1 overflow-hidden">
                                <div className="text-sm text-sidebar-foreground truncate">
                                  {conversation.title}
                                </div>
                                <div className="text-xs text-muted-foreground truncate">
                                  {formatDistanceToNow(conversation.updatedAt * 1000, { addSuffix: true })}
                                </div>
                              </div>
                            </button>
                            
                            {/* Menu button - always visible */}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  className="shrink-0 w-7 h-7 mr-1 flex items-center justify-center rounded border border-muted-foreground/40 bg-muted/50 hover:bg-muted text-sidebar-foreground"
                                  onClick={(e) => e.stopPropagation()}
                                  data-testid={`button-conversation-menu-${conversation.id}`}
                                  title="Conversation options"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-40">
                                <DropdownMenuItem
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartEditTitle(conversation.id, conversation.title);
                                  }}
                                  data-testid={`button-rename-conversation-${conversation.id}`}
                                >
                                  <Edit2 className="w-4 h-4 mr-2" />
                                  Rename
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteConversation(conversation.id);
                                  }}
                                  data-testid={`button-delete-conversation-${conversation.id}`}
                                >
                                  <Trash2 className="w-4 h-4 mr-2" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        )}
                      </li>
                    ))
                  )}
                </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-primary" />
              </div>
              <span className="text-sm font-medium truncate" data-testid="text-username">
                {state.user?.username}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsCreditsDialogOpen(true)}
                data-testid="button-credits"
                title="Credits"
              >
                <Info className="w-4 h-4" />
              </Button>
              <ThemeSelector />
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                data-testid="button-logout"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>

      {/* New Project Dialog */}
      <Dialog open={isNewProjectDialogOpen} onOpenChange={setIsNewProjectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Project</DialogTitle>
            <DialogDescription>
              Projects help you organize your conversations by topic or purpose.
            </DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Project name"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreateProject();
            }}
            data-testid="input-project-name"
          />
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setIsNewProjectDialogOpen(false)}
              data-testid="button-cancel-project"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleCreateProject}
              disabled={!newProjectName.trim()}
              data-testid="button-create-project"
            >
              Create Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Credits Dialog */}
      <Dialog open={isCreditsDialogOpen} onOpenChange={setIsCreditsDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">KyrosAI Credits</DialogTitle>
            <DialogDescription>
              Built with love and powered by amazing technologies
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="font-medium">Created by</p>
                  <p className="text-sm text-muted-foreground">Adam Bailey</p>
                </div>
              </div>
              
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-blue-500" />
                </div>
                <div>
                  <p className="font-medium">AI Development</p>
                  <p className="text-sm text-muted-foreground">Replit Agent (Claude)</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4 text-orange-500" />
                </div>
                <div>
                  <p className="font-medium">Text AI</p>
                  <p className="text-sm text-muted-foreground">Groq API (Llama, Mixtral)</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-purple-500/10 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-purple-500" />
                </div>
                <div>
                  <p className="font-medium">Image Generation</p>
                  <p className="text-sm text-muted-foreground">Puter.js (DALL-E, FLUX)</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-green-500/10 flex items-center justify-center shrink-0">
                  <FolderOpen className="w-4 h-4 text-green-500" />
                </div>
                <div>
                  <p className="font-medium">Hosted on</p>
                  <p className="text-sm text-muted-foreground">Replit</p>
                </div>
              </div>
            </div>
            
            <div className="pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground text-center">
                KyrosAI v1.0 - A premium AI chat experience
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
