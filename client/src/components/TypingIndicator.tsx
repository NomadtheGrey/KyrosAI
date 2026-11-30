import { Sparkles } from "lucide-react";

interface TypingIndicatorProps {
  routingBanner?: string;
}

export function TypingIndicator({ routingBanner }: TypingIndicatorProps) {
  return (
    <div className="flex gap-3 md:gap-4 animate-fade-in-up" data-testid="typing-indicator">
      {/* Avatar */}
      <div className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center bg-card border border-card-border text-muted-foreground">
        <Sparkles className="w-4 h-4" />
      </div>

      {/* Typing bubble */}
      <div className="flex flex-col gap-1 items-start">
        {/* Routing banner */}
        {routingBanner && (
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs text-primary">
            {routingBanner}
          </div>
        )}

        <div className="rounded-2xl px-4 py-3 bg-[hsl(var(--assistant-bubble))]">
          <div className="flex gap-1 items-center h-5">
            <span 
              className="w-2 h-2 rounded-full bg-muted-foreground animate-typing-dot"
              style={{ animationDelay: "0ms" }}
            />
            <span 
              className="w-2 h-2 rounded-full bg-muted-foreground animate-typing-dot"
              style={{ animationDelay: "200ms" }}
            />
            <span 
              className="w-2 h-2 rounded-full bg-muted-foreground animate-typing-dot"
              style={{ animationDelay: "400ms" }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
