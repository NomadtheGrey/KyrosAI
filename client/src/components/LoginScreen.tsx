import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sparkles, ArrowRight, Zap, Brain, MessageSquare } from "lucide-react";

export function LoginScreen() {
  const { login } = useApp();
  const [username, setUsername] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    
    setIsLoading(true);
    // Small delay for visual feedback
    await new Promise(resolve => setTimeout(resolve, 400));
    login(username.trim());
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 md:p-6">
      <div className="w-full max-w-md space-y-8">
        {/* Logo and branding */}
        <div className="text-center space-y-4 animate-fade-in-up">
          <div className="inline-flex items-center justify-center w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-primary/10 border border-primary/20 mb-2">
            <Sparkles className="w-8 h-8 md:w-10 md:h-10 text-primary" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            KyrosAI
          </h1>
          <p className="text-muted-foreground text-base md:text-lg max-w-sm mx-auto leading-relaxed">
            Your premium AI assistant with multi-model intelligence
          </p>
        </div>

        {/* Login form */}
        <form 
          onSubmit={handleSubmit} 
          className="space-y-4 animate-fade-in-up"
          style={{ animationDelay: "100ms" }}
        >
          <div className="space-y-2">
            <label 
              htmlFor="username" 
              className="text-sm font-medium text-muted-foreground"
            >
              Enter your username to begin
            </label>
            <Input
              id="username"
              data-testid="input-username"
              type="text"
              placeholder="Your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-12 text-base"
              autoComplete="username"
              autoFocus
              disabled={isLoading}
            />
          </div>
          
          <Button
            type="submit"
            data-testid="button-login"
            className="w-full h-12 text-base font-medium gap-2"
            disabled={!username.trim() || isLoading}
          >
            {isLoading ? (
              <>
                <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                Starting your session...
              </>
            ) : (
              <>
                Get Started
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>
        </form>

        {/* Features preview */}
        <div 
          className="grid grid-cols-3 gap-3 pt-6 animate-fade-in-up"
          style={{ animationDelay: "200ms" }}
        >
          <FeatureCard
            icon={<Brain className="w-5 h-5" />}
            label="Multi-Model"
          />
          <FeatureCard
            icon={<MessageSquare className="w-5 h-5" />}
            label="Chat History"
          />
          <FeatureCard
            icon={<Zap className="w-5 h-5" />}
            label="Fast Responses"
          />
        </div>

        {/* Footer note */}
        <p 
          className="text-center text-xs text-muted-foreground/60 animate-fade-in-up"
          style={{ animationDelay: "300ms" }}
        >
          No password required. Your data is stored locally.
        </p>
      </div>
    </div>
  );
}

function FeatureCard({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2 p-3 rounded-lg bg-card border border-card-border">
      <div className="text-muted-foreground">{icon}</div>
      <span className="text-xs text-muted-foreground font-medium">{label}</span>
    </div>
  );
}
