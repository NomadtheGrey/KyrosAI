import { useApp } from "@/context/AppContext";
import { THEMES, type ThemeId } from "@shared/schema";
import { Check, Palette } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

export function ThemeSelector() {
  const { state, setTheme } = useApp();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          data-testid="button-theme-selector"
          className="shrink-0"
        >
          <Palette className="w-4 h-4" />
          <span className="sr-only">Select theme</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent 
        align="end" 
        className="w-64 p-2"
        sideOffset={8}
      >
        <div className="px-2 py-1.5 mb-2">
          <p className="text-sm font-medium">Choose Theme</p>
          <p className="text-xs text-muted-foreground">Select your preferred color scheme</p>
        </div>
        <ScrollArea className="h-72">
          <div className="grid grid-cols-2 gap-2 pr-2">
            {THEMES.map((theme) => (
              <ThemeOption
                key={theme.id}
                theme={theme}
                isSelected={state.theme === theme.id}
                onSelect={() => setTheme(theme.id)}
              />
            ))}
          </div>
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface ThemeOptionProps {
  theme: typeof THEMES[number];
  isSelected: boolean;
  onSelect: () => void;
}

function ThemeOption({ theme, isSelected, onSelect }: ThemeOptionProps) {
  return (
    <button
      onClick={onSelect}
      data-testid={`button-theme-${theme.id}`}
      className={`
        relative flex flex-col items-start gap-2 p-2 rounded-md border transition-all
        hover-elevate active-elevate-2
        ${isSelected 
          ? "border-primary bg-primary/5" 
          : "border-border bg-card"
        }
      `}
    >
      {/* Color preview circles */}
      <div className="flex gap-1">
        {theme.preview.map((color, i) => (
          <div
            key={i}
            className="w-4 h-4 rounded-full border border-border/50"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      
      {/* Theme name */}
      <span className="text-xs font-medium truncate w-full text-left">
        {theme.name}
      </span>

      {/* Selected indicator */}
      {isSelected && (
        <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
          <Check className="w-2.5 h-2.5 text-primary-foreground" />
        </div>
      )}
    </button>
  );
}
