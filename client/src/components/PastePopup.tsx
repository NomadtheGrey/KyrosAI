import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, ImageIcon, FileText, Check, GripHorizontal } from "lucide-react";

export type PastedContent = {
  type: 'image' | 'text';
  data: string;
  suggestedName: string;
};

interface PastePopupProps {
  content: PastedContent | null;
  onConfirm: (name: string, content: PastedContent) => void;
  onCancel: () => void;
  existingAttachmentCount: number;
}

export function PastePopup({ content, onConfirm, onCancel, existingAttachmentCount }: PastePopupProps) {
  const [fileName, setFileName] = useState("");
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; initialX: number; initialY: number } | null>(null);

  useEffect(() => {
    if (content) {
      const count = existingAttachmentCount + 1;
      if (content.type === 'image') {
        setFileName(`image-content-${count}.png`);
      } else {
        setFileName(`text-content-${count}.txt`);
      }
      setPosition({ x: 0, y: 0 });
    }
  }, [content, existingAttachmentCount]);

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

  if (!content) return null;

  const handleConfirm = () => {
    onConfirm(fileName || content.suggestedName, content);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleConfirm();
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  return createPortal(
    <div 
      className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
      data-testid="paste-popup-overlay"
    >
      <div 
        className="bg-card border border-card-border rounded-xl shadow-lg max-w-md w-full p-4"
        style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
        onClick={e => e.stopPropagation()}
        data-testid="paste-popup"
      >
        <div 
          className="flex items-center justify-between mb-4 cursor-move select-none"
          onMouseDown={handleMouseDown}
        >
          <div className="flex items-center gap-2">
            <GripHorizontal className="w-4 h-4 text-muted-foreground" />
            {content.type === 'image' ? (
              <ImageIcon className="w-5 h-5 text-primary" />
            ) : (
              <FileText className="w-5 h-5 text-primary" />
            )}
            <h3 className="font-medium">
              {content.type === 'image' ? 'Paste Image' : 'Paste Text'}
            </h3>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onCancel}
            data-testid="button-paste-cancel"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {content.type === 'image' ? (
          <div className="mb-4 rounded-lg overflow-hidden border border-border bg-muted">
            <img 
              src={content.data} 
              alt="Pasted content"
              className="max-h-48 w-full object-contain"
            />
          </div>
        ) : (
          <div className="mb-4 rounded-lg border border-border bg-muted p-3 max-h-48 overflow-auto">
            <pre className="text-sm font-mono whitespace-pre-wrap break-words text-foreground/80">
              {content.data.length > 500 ? content.data.slice(0, 500) + '...' : content.data}
            </pre>
            {content.data.length > 500 && (
              <p className="text-xs text-muted-foreground mt-2">
                +{content.data.length - 500} more characters
              </p>
            )}
          </div>
        )}

        <div className="mb-4">
          <label className="text-sm text-muted-foreground mb-1 block">Filename</label>
          <Input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={content.type === 'image' ? 'image-content-1.png' : 'text-content-1.txt'}
            className="text-sm"
            autoFocus
            data-testid="input-paste-filename"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onCancel}
            data-testid="button-paste-dismiss"
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            data-testid="button-paste-confirm"
          >
            <Check className="w-4 h-4 mr-1" />
            Add Attachment
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
