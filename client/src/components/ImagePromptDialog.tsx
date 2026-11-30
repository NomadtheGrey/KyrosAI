import { createPortal } from "react-dom";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ImageIcon, MessageSquare, GripHorizontal } from "lucide-react";

interface ImagePromptDialogProps {
  isOpen: boolean;
  prompt: string;
  onGenerateImage: () => void;
  onSendAsText: () => void;
}

export function ImagePromptDialog({ isOpen, prompt, onGenerateImage, onSendAsText }: ImagePromptDialogProps) {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPosition({ x: 0, y: 0 });
    }
  }, [isOpen]);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging && dragRef.current) {
        const deltaX = e.clientX - dragRef.current.startX;
        const deltaY = e.clientY - dragRef.current.startY;
        setPosition({
          x: dragRef.current.initialX + deltaX,
          y: dragRef.current.initialY + deltaY
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      dragRef.current = null;
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  if (!isOpen) return null;

  return createPortal(
    <div 
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      data-testid="image-prompt-dialog-overlay"
    >
      <div 
        className="bg-card border border-card-border rounded-xl shadow-lg max-w-md w-full p-5"
        style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
        data-testid="image-prompt-dialog"
      >
        <div 
          className="flex items-center gap-3 mb-4 cursor-move select-none"
          onMouseDown={handleMouseDown}
        >
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <ImageIcon className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <h3 className="font-medium">Image request detected</h3>
            <p className="text-sm text-muted-foreground">This looks like an image generation request</p>
          </div>
          <GripHorizontal className="w-5 h-5 text-muted-foreground" />
        </div>

        <div className="mb-5 p-3 rounded-lg bg-muted/50 border border-border">
          <p className="text-sm text-foreground/80 line-clamp-2">"{prompt}"</p>
        </div>

        <div className="flex flex-col gap-2">
          <Button
            onClick={onGenerateImage}
            className="w-full"
            data-testid="button-generate-image"
          >
            <ImageIcon className="w-4 h-4 mr-2" />
            Generate Image
          </Button>
          <Button
            variant="outline"
            onClick={onSendAsText}
            className="w-full"
            data-testid="button-send-as-text"
          >
            <MessageSquare className="w-4 h-4 mr-2" />
            Send as Text
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

const IMAGE_PROMPT_PATTERNS = [
  /^generate\s+(an?\s+)?(image|picture|photo|art|artwork|illustration|drawing)/i,
  /^create\s+(an?\s+)?(image|picture|photo|art|artwork|illustration|drawing)/i,
  /^make\s+(me\s+)?(an?\s+)?(image|picture|photo|art|artwork|illustration|drawing)/i,
  /^draw\s+(me\s+)?/i,
  /^paint\s+(me\s+)?/i,
  /^design\s+(an?\s+)?/i,
  /^show\s+me\s+(an?\s+)?(image|picture|photo)/i,
  /^visualize\s+/i,
  /^render\s+(an?\s+)?/i,
  /^imagine\s+(an?\s+)?/i,
  /can\s+you\s+(generate|create|make|draw|paint)\s+(me\s+)?(an?\s+)?(image|picture|photo)/i,
  /i\s+(want|need)\s+(an?\s+)?(image|picture|photo)\s+of/i,
];

export function detectImagePrompt(text: string): boolean {
  const trimmed = text.trim().toLowerCase();
  return IMAGE_PROMPT_PATTERNS.some(pattern => pattern.test(trimmed));
}
