import { useApp, AppProvider } from "@/context/AppContext";
import { LoginScreen } from "@/components/LoginScreen";
import { ChatSidebar } from "@/components/ChatSidebar";
import { ChatArea } from "@/components/ChatArea";
import { ThemeSelector } from "@/components/ThemeSelector";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger, SidebarInset } from "@/components/ui/sidebar";
import { CodeDumpButton } from '@/components/CodeDumpButton';

function AppContent() {
  const { state } = useApp();

  if (!state.user) {
    return <LoginScreen />;
  }

  const sidebarStyle = {
    "--sidebar-width": "280px",
    "--sidebar-width-icon": "56px",
  } as React.CSSProperties;

  const currentConversationTitle = state.currentConversationId
    ? state.conversations.find(c => c.id === state.currentConversationId)?.title || "New Chat"
    : "New Chat";

  return (
    <SidebarProvider style={sidebarStyle}>
      <div className="flex h-screen w-full overflow-hidden">
        <ChatSidebar />
        <SidebarInset className="flex flex-col flex-1 min-w-0">
          {/* Header with fixed app name + conversation title */}
          <header className="sticky top-0 z-40 flex items-center justify-between gap-4 px-4 py-3 border-b border-border bg-background/80 backdrop-blur-lg">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarTrigger data-testid="button-sidebar-toggle" />
              <div className="flex flex-col min-w-0">
                <h1 className="text-lg font-bold text-foreground tracking-tight truncate">
                  KyrosAI
                </h1>
                <p className="text-xs text-muted-foreground truncate hidden sm:block">
                  {currentConversationTitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSelector />
            </div>
          </header>

          {/* Main chat area */}
          <main className="flex-1 overflow-hidden relative">
            <ChatArea />
          </main>
        </SidebarInset>
        <CodeDumpButton />
      </div>
    </SidebarProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppProvider>
          <AppContent />
          <Toaster />
        </AppProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;