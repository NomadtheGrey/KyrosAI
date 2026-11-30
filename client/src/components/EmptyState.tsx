import { Sparkles, FolderOpen, MessageSquare, Zap, Brain, ImageIcon } from "lucide-react";

interface EmptyStateProps {
  type: "no-project" | "no-messages";
  onPromptClick?: (prompt: string) => void; // New prop to fill input
}

const exampleSets = [
  [
    "Explain quantum computing like I'm 10",
    "Brainstorm a dark fantasy RPG campaign",
    "Help debug this JavaScript error",
    "/img A cyberpunk city at midnight",
  ],
  [
    "Write a professional email declining a job offer",
    "Generate 5 business ideas for sustainable tech",
    "Summarize the latest AI news",
    "/img A magical forest with glowing mushrooms",
  ],
  [
    "Plan a 7-day trip to Japan on a budget",
    "Create a workout routine for beginners",
    "Roleplay as a pirate captain",
    "/img An ancient library filled with floating books",
  ],
];

export function EmptyState({ type, onPromptClick }: EmptyStateProps) {
  // Rotate sets — simple index or random
  const examples = exampleSets[Math.floor(Math.random() * exampleSets.length)];

  if (type === "no-project") {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
          <FolderOpen className="w-8 h-8 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-semibold mb-2">Select or Create a Project</h2>
        <p className="text-muted-foreground max-w-sm">
          Organize your chats into projects from the sidebar.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] p-6 text-center">
      <div className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-6 animate-pulse-glow">
        <Sparkles className="w-10 h-10 text-primary" />
      </div>

      <h2 className="text-2xl font-semibold mb-2">What would you like to explore?</h2>
      <p className="text-muted-foreground max-w-md mb-8">
        Ask anything, upload files, or type <code className="px-1.5 py-0.5 rounded bg-muted text-sm">/img</code> for AI images.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-2xl w-full mb-8">
        <FeatureHint icon={<MessageSquare />} title="Chat Freely" description="Ideas, code, stories, anything" />
        <FeatureHint icon={<Brain />} title="Multi-Agent Power" description="Agents collaborate for deeper insights" />
        <FeatureHint icon={<ImageIcon />} title="Image Generation" description="/img + prompt for stunning visuals" />
      </div>

      <div className="w-full max-w-2xl">
        <p className="text-sm text-muted-foreground mb-3">Quick starts (tap to try):</p>
        <div className="flex flex-wrap gap-3 justify-center">
          {examples.map((prompt) => (
            <button
              key={prompt}
              onClick={() => onPromptClick?.(prompt)}
              className="px-4 py-2 rounded-lg bg-muted/70 border border-border text-sm hover:bg-primary/10 hover:border-primary transition-all"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function FeatureHint({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center gap-2 p-4 rounded-xl bg-card border border-card-border">
      <div className="text-primary">{icon}</div>
      <div className="text-sm font-medium">{title}</div>
      <div className="text-xs text-muted-foreground text-center">{description}</div>
    </div>
  );
}