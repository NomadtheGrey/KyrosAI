import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Paperclip, Plus, FileText, Image, Trash2 } from "lucide-react";
import type { ProjectAttachment } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";

interface ProjectAttachmentsProps {
  projectId: number;
}

export function ProjectAttachments({ projectId }: ProjectAttachmentsProps) {
  const queryClient = useQueryClient();
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newAttachmentName, setNewAttachmentName] = useState("");
  const [newAttachmentContent, setNewAttachmentContent] = useState("");
  const [newAttachmentType, setNewAttachmentType] = useState<"text" | "instruction">("instruction");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: attachmentsData, isLoading } = useQuery<{ attachments: ProjectAttachment[] }>({
    queryKey: ["/api/projects", projectId, "attachments"],
    enabled: !!projectId,
  });

  const attachments = attachmentsData?.attachments || [];

  const createMutation = useMutation({
    mutationFn: async (data: { name: string; type: string; content: string }) => {
      return apiRequest("POST", `/api/projects/${projectId}/attachments`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", projectId, "attachments"] });
      setIsAddDialogOpen(false);
      setNewAttachmentName("");
      setNewAttachmentContent("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (attachmentId: number) => {
      return apiRequest("DELETE", `/api/attachments/${attachmentId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", projectId, "attachments"] });
    },
  });

  const handleAddAttachment = () => {
    if (!newAttachmentName.trim() || !newAttachmentContent.trim()) return;
    createMutation.mutate({
      name: newAttachmentName.trim(),
      type: newAttachmentType,
      content: newAttachmentContent.trim(),
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = reader.result as string;
      const isImage = file.type.startsWith("image/");
      
      createMutation.mutate({
        name: file.name,
        type: isImage ? "image" : "text",
        content: content,
      });
    };
    
    if (file.type.startsWith("image/")) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
    
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "image":
        return <Image className="w-3 h-3" />;
      default:
        return <FileText className="w-3 h-3" />;
    }
  };

  return (
    <div className="px-2 py-2">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
          <Paperclip className="w-3 h-3" />
          Project Context
        </span>
        <div className="flex items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileUpload}
            accept="image/*,.txt,.md,.json"
            data-testid="input-attachment-file"
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            title="Upload file"
            data-testid="button-upload-attachment"
          >
            <Plus className="w-4 h-4" />
          </Button>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                title="Add instruction"
                data-testid="button-add-instruction"
              >
                <FileText className="w-4 h-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Add Project Context</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <label className="text-sm font-medium">Name</label>
                  <Input
                    value={newAttachmentName}
                    onChange={(e) => setNewAttachmentName(e.target.value)}
                    placeholder="e.g., Style Guide, Project Requirements"
                    className="mt-1"
                    data-testid="input-attachment-name"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Instructions / Content</label>
                  <Textarea
                    value={newAttachmentContent}
                    onChange={(e) => setNewAttachmentContent(e.target.value)}
                    placeholder="Enter instructions or context that the AI should know about for this project..."
                    className="mt-1 min-h-[150px]"
                    data-testid="input-attachment-content"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setIsAddDialogOpen(false)}
                    data-testid="button-cancel-attachment"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleAddAttachment}
                    disabled={!newAttachmentName.trim() || !newAttachmentContent.trim() || createMutation.isPending}
                    data-testid="button-save-attachment"
                  >
                    {createMutation.isPending ? "Saving..." : "Save"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {isLoading ? (
        <div className="text-xs text-muted-foreground">Loading...</div>
      ) : attachments.length === 0 ? (
        <div className="text-xs text-muted-foreground italic">
          No project context yet. Add instructions or files to give AI more context.
        </div>
      ) : (
        <div className="space-y-1">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="flex items-center justify-between text-xs p-1.5 rounded bg-muted/50 group"
              data-testid={`attachment-${attachment.id}`}
            >
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {getTypeIcon(attachment.type)}
                <span className="truncate">{attachment.name}</span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="opacity-0 group-hover:opacity-100"
                onClick={() => deleteMutation.mutate(attachment.id)}
                data-testid={`button-delete-attachment-${attachment.id}`}
              >
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Hook to get project attachments for AI context
export function useProjectAttachments(projectId: number | null) {
  const { data } = useQuery<{ attachments: ProjectAttachment[] }>({
    queryKey: ["/api/projects", projectId, "attachments"],
    enabled: !!projectId,
  });

  return data?.attachments || [];
}
