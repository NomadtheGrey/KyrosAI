import { useState, useRef, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Send, Paperclip, ImageIcon, X, Square, RotateCcw } from "lucide-react";
import { type ModelId, type GroqModel } from "@/lib/groqAI";
import { 
  type ImageProvider, 
  type PollinationsModel,
  type ProviderStatus,
  getImageProvider, 
  setImageProvider,
  fetchPollinationsModels,
  getCachedPollinationsModels,
  getSelectedPollinationsModel,
  setSelectedPollinationsModel as persistPollinationsModel,
  getPollinationsStatus,
  isPollinationsUsingFallback,
  invalidatePollinationsModelsCache,
} from "@/lib/pollinations";
import {
  type PuterImageModel,
  getPuterImageModelsByCategory,
  getSelectedPuterModel,
  setSelectedPuterModel as persistPuterModel,
  fetchPuterImageModels,
  getPuterStatus,
  resetPuterSession,
} from "@/lib/puterAI";
import {
  getAirforceModelsByCategory,
  getSelectedAirforceModel,
  setSelectedAirforceModel as persistAirforceModel,
  fetchAirforceModels,
  getAirforceStatus,
} from "@/lib/airforce";
import { PastePopup, type PastedContent } from "./PastePopup";
import { ImagePromptDialog, detectImagePrompt } from "./ImagePromptDialog";

export type Attachment = {
  url: string;
  name: string;
  type: 'image' | 'text';
};

export interface ImageGenerateOptions {
  prompt: string;
  provider: ImageProvider;
  model: string;
}

interface ChatInputProps {
  onSendMessage: (message: string) => void;
  onFileUpload: (file: File) => void;
  disabled?: boolean;
  isGenerating?: boolean;
  onStop?: () => void;
  selectedModel: ModelId;
  onModelChange: (model: ModelId) => void;
  availableModels: GroqModel[];
  onImageGenerate?: (options: ImageGenerateOptions) => void;
  attachments?: Attachment[];
  onRemoveAttachment?: (index: number) => void;
  onAddAttachment?: (attachment: Attachment) => void;
  lastGeneratedImage?: string | null;
  refreshAccountRef?: React.MutableRefObject<(() => Promise<void>) | null>;
}

export function ChatInput({ 
  onSendMessage, 
  onFileUpload, 
  disabled, 
  isGenerating,
  onStop,
  selectedModel, 
  onModelChange,
  availableModels,
  onImageGenerate,
  attachments = [],
  onRemoveAttachment,
  onAddAttachment,
  lastGeneratedImage,
  refreshAccountRef
}: ChatInputProps) {
  const [message, setMessage] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [imageMode, setImageMode] = useState(false);
  const [imageProvider, setImageProviderState] = useState<ImageProvider>(getImageProvider);
  const [pastedContent, setPastedContent] = useState<PastedContent | null>(null);
  const [showImagePromptDialog, setShowImagePromptDialog] = useState(false);
  const [pendingImagePrompt, setPendingImagePrompt] = useState("");
  const [pollinationsModels, setPollinationsModels] = useState<PollinationsModel[]>(getCachedPollinationsModels);
  const [selectedPollinationsModel, setSelectedPollinationsModelState] = useState(getSelectedPollinationsModel);
  const [selectedPuterModel, setSelectedPuterModelState] = useState(getSelectedPuterModel);
  const [selectedAirforceModel, setSelectedAirforceModelState] = useState(getSelectedAirforceModel);
  const [puterModelsLoaded, setPuterModelsLoaded] = useState(false);
  const [airforceModelsLoaded, setAirforceModelsLoaded] = useState(false);
  const [, forceUpdate] = useState(0);
  const [pollinationsBalance, setPollinationsBalance] = useState<number | null>(null);
  const [pollinationsNextReset, setPollinationsNextReset] = useState<string | null>(null);
  const [pollinationsTier, setPollinationsTier] = useState<string | null>(null);
  const [pollinationsAccountLoading, setPollinationsAccountLoading] = useState(false);
  
  // These will update after dynamic fetch completes (need forceUpdate to trigger re-render)
  const puterModelCategories = getPuterImageModelsByCategory();
  const airforceModelCategories = getAirforceModelsByCategory();
  const puterAvailable = puterModelsLoaded && puterModelCategories.length > 0;
  const airforceAvailable = airforceModelsLoaded && airforceModelCategories.length > 0;
  const pollinationsAvailable = pollinationsModels.length > 0;
  
  const setSelectedPollinationsModel = (model: string) => {
    setSelectedPollinationsModelState(model);
    persistPollinationsModel(model);
  };
  
  const setSelectedPuterModel = (model: string) => {
    setSelectedPuterModelState(model);
    persistPuterModel(model);
  };

  const setSelectedAirforceModel = (model: string) => {
    setSelectedAirforceModelState(model);
    persistAirforceModel(model);
  };
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const handlePaste = useCallback((e: ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const blob = item.getAsFile();
        if (blob) {
          const reader = new FileReader();
          reader.onload = (event) => {
            const dataUrl = event.target?.result as string;
            if (dataUrl) {
              setPastedContent({
                type: 'image',
                data: dataUrl,
                suggestedName: `image-content-${attachments.length + 1}.png`
              });
            }
          };
          reader.readAsDataURL(blob);
        }
        return;
      }
      
      if (item.type === 'text/plain') {
        e.preventDefault();
        const textarea = textareaRef.current;
        const selStart = textarea?.selectionStart ?? 0;
        const selEnd = textarea?.selectionEnd ?? 0;
        
        item.getAsString((text) => {
          // Show popup for substantial content: 100+ chars OR 3+ lines (catches ASCII art, code, etc.)
          const lineCount = text ? text.split('\n').length : 0;
          if (text && (text.length > 100 || lineCount >= 3)) {
            setPastedContent({
              type: 'text',
              data: text,
              suggestedName: `text-content-${attachments.length + 1}.txt`
            });
          } else if (text) {
            setMessage(prev => {
              const newValue = prev.slice(0, selStart) + text + prev.slice(selEnd);
              requestAnimationFrame(() => {
                if (textareaRef.current) {
                  const newPos = selStart + text.length;
                  textareaRef.current.setSelectionRange(newPos, newPos);
                }
              });
              return newValue;
            });
          }
        });
        return;
      }
    }
  }, [attachments.length]);
  
  useEffect(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.addEventListener('paste', handlePaste);
      return () => textarea.removeEventListener('paste', handlePaste);
    }
  }, [handlePaste]);
  
  const handlePasteConfirm = (name: string, content: PastedContent) => {
    if (onAddAttachment) {
      onAddAttachment({
        url: content.data,
        name: name,
        type: content.type
      });
    }
    setPastedContent(null);
  };
  
  const handlePasteCancel = () => {
    if (pastedContent && pastedContent.type === 'text') {
      const text = pastedContent.data;
      setMessage(prev => prev + text);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newPos = textareaRef.current.value.length;
          textareaRef.current.setSelectionRange(newPos, newPos);
        }
      });
    }
    setPastedContent(null);
  };

  const fetchPollinationsAccount = useCallback(async () => {
    setPollinationsAccountLoading(true);
    try {
      const [balRes, profRes] = await Promise.all([
        fetch("/api/image/pollinations/balance"),
        fetch("/api/image/pollinations/profile"),
      ]);
      if (balRes.ok) {
        const b = await balRes.json();
        setPollinationsBalance(typeof b.balance === "number" ? b.balance : null);
      }
      if (profRes.ok) {
        const p = await profRes.json();
        setPollinationsNextReset(p.nextResetAt ?? null);
        setPollinationsTier(p.tier ?? null);
      }
    } catch {
      // silently fail — UI handles null state
    } finally {
      setPollinationsAccountLoading(false);
    }
  }, []);

  const handleProviderChange = (provider: ImageProvider) => {
    setImageProviderState(provider);
    setImageProvider(provider);
    if (provider === "pollinations") {
      fetchPollinationsAccount();
    }
  };

  // Expose fetchPollinationsAccount via ref so parent (ChatArea) can trigger a refresh after generation
  useEffect(() => {
    if (refreshAccountRef) {
      refreshAccountRef.current = fetchPollinationsAccount;
    }
  }, [fetchPollinationsAccount, refreshAccountRef]);

  // Fetch all image provider models dynamically on mount
  useEffect(() => {
    // Fetch Pollinations models
    fetchPollinationsModels().then(models => {
      setPollinationsModels(models);
      forceUpdate(n => n + 1);
    });
    // Fetch Pollinations account info if it's the active provider on mount
    if (getImageProvider() === "pollinations") {
      fetchPollinationsAccount();
    }

    // Fetch Puter models
    fetchPuterImageModels().then(() => {
      setPuterModelsLoaded(true);
      forceUpdate(n => n + 1);
    });

    // Fetch API.Airforce models
    fetchAirforceModels().then(() => {
      setAirforceModelsLoaded(true);
      forceUpdate(n => n + 1);
    });
    
  }, []);
  
  // No auto-switch: let users select any provider they want, even if it shows issues

  const formatResetTime = (isoString: string | null): string => {
    if (!isoString) return "";
    const resetDate = new Date(isoString);
    const now = new Date();
    const diffMs = resetDate.getTime() - now.getTime();
    if (diffMs <= 0) return "soon";
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (diffHours > 0) return `${diffHours}h ${diffMins}m`;
    return `${diffMins}m`;
  };

  const getImagesRemaining = (balance: number | null, modelId: string): number | null => {
    if (balance === null) return null;
    // If balance is effectively zero, always show 0 images remaining regardless of model cost
    if (balance <= 1e-10) return 0;
    const model = pollinationsModels.find(m => m.id === modelId);
    if (!model || !model.costPerImage || model.costPerImage <= 0) return null;
    return Math.floor(balance / model.costPerImage);
  };

  const selectedModelData = pollinationsModels.find(m => m.id === selectedPollinationsModel);
  const imagesRemaining = getImagesRemaining(pollinationsBalance, selectedPollinationsModel);

  // Auto-resize textarea based on content
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [message]);

  const getSelectedModelForProvider = (): string => {
    switch (imageProvider) {
      case "pollinations":
        return selectedPollinationsModel;
      case "puter":
        return selectedPuterModel;
      case "airforce":
        return selectedAirforceModel;
      default:
        return selectedPollinationsModel;
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();

    if (pendingFile) {
      onFileUpload(pendingFile);
      setPendingFile(null);
      return;
    }

    if (!message.trim() || disabled) return;
    
    if (imageMode && onImageGenerate) {
      onImageGenerate({
        prompt: message.trim(),
        provider: imageProvider,
        model: getSelectedModelForProvider(),
      });
      setMessage("");
      // Keep image mode on — user likely wants to generate another image
    } else {
      // Check if this looks like an image prompt
      if (!imageMode && onImageGenerate && detectImagePrompt(message)) {
        setPendingImagePrompt(message.trim());
        setShowImagePromptDialog(true);
        return;
      }
      onSendMessage(message.trim());
      setMessage("");
    }

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };
  
  const handleImagePromptConfirm = () => {
    if (onImageGenerate && pendingImagePrompt) {
      // Strip any leading "generate image:" prefix — ChatArea adds it, so if the user
      // typed it manually (e.g. copied from chat history), we'd get it twice
      const cleanPrompt = pendingImagePrompt.replace(/^generate\s+image:\s*/i, "").trim();
      onImageGenerate({
        prompt: cleanPrompt,
        provider: imageProvider,
        model: getSelectedModelForProvider(),
      });
      setMessage("");
    }
    setShowImagePromptDialog(false);
    setPendingImagePrompt("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };
  
  const handleImagePromptSendAsText = () => {
    if (pendingImagePrompt) {
      onSendMessage(pendingImagePrompt);
      setMessage("");
    }
    setShowImagePromptDialog(false);
    setPendingImagePrompt("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const toggleImageMode = () => {
    if (imageMode) {
      setImageMode(false);
    } else {
      setImageMode(true);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Drag & drop handling
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      setPendingFile(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setPendingFile(e.target.files[0]);
    }
  };

  const isImageCommand = message.toLowerCase().startsWith("/img ") || imageMode;

  return (
    <div className="sticky bottom-0 left-0 right-0 bg-background/80 backdrop-blur-lg border-t border-border pb-safe">
      <form
        onSubmit={handleSubmit}
        onDragEnter={handleDrag}
        className="max-w-3xl mx-auto p-4"
      >
        {/* Drag overlay */}
        {dragActive && (
          <div
            className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center"
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
          >
            <div className="border-2 border-dashed border-primary rounded-xl p-12 text-center">
              <Paperclip className="w-12 h-12 mx-auto mb-4 text-primary" />
              <p className="text-lg font-medium">Drop your file here</p>
              <p className="text-sm text-muted-foreground mt-1">
                PDF, TXT, or other documents
              </p>
            </div>
          </div>
        )}

        {/* Pending file preview */}
        {pendingFile && (
          <div className="mb-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-card border border-card-border">
            <Paperclip className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-sm truncate flex-1">{pendingFile.name}</span>
            <span className="text-xs text-muted-foreground">
              {(pendingFile.size / 1024).toFixed(1)} KB
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setPendingFile(null)}
            >
              <X className="w-3 h-3" />
            </Button>
          </div>
        )}

        {/* Attachments preview - supports multiple files */}
        {attachments.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2" data-testid="attachments-preview">
            {attachments.map((attachment, index) => (
              <div 
                key={index}
                className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-primary/10 border border-primary/20"
                data-testid={`attachment-${index}`}
              >
                {attachment.type === 'image' ? (
                  <img 
                    src={attachment.url} 
                    alt={attachment.name}
                    className="w-8 h-8 object-cover rounded"
                  />
                ) : (
                  <div className="w-8 h-8 flex items-center justify-center rounded bg-primary/20">
                    <Paperclip className="w-4 h-4 text-primary" />
                  </div>
                )}
                <span className="text-xs text-primary truncate max-w-[100px]">{attachment.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 text-primary hover:text-primary/80"
                  onClick={() => onRemoveAttachment?.(index)}
                  data-testid={`button-remove-attachment-${index}`}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Image command hint with provider and model selectors */}
        {isImageCommand && (
          <div className="mb-3 flex flex-col gap-2 px-3 py-2 rounded-lg bg-primary/10 border border-primary/20">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-primary" />
                <span className="text-sm text-primary">
                  Image mode - describe what you want to create
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-primary hover:text-primary/80"
                onClick={() => setImageMode(false)}
                data-testid="button-close-image-mode"
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs text-primary/70">Provider:</span>
                <select
                  value={imageProvider}
                  onChange={(e) => handleProviderChange(e.target.value as ImageProvider)}
                  className="px-2 py-1 rounded bg-primary/20 border border-primary/30 text-xs text-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  data-testid="select-image-provider"
                >
                  <option value="pollinations">
                    Pollinations{getPollinationsStatus() === "loading" ? " - loading..." : getPollinationsStatus() === "needs-api-key" ? " (needs API key)" : getPollinationsStatus() === "issues" ? " - limited" : " (Free)"}
                  </option>
                  <option value="puter">
                    Puter.js (Free){getPuterStatus() === "loading" ? " - loading..." : getPuterStatus() === "unavailable" ? " - unavailable" : ""}
                  </option>
                  <option value="airforce">
                    API.Airforce{getAirforceStatus() === "loading" ? " - loading..." : getAirforceStatus() === "needs-api-key" ? " (needs key)" : getAirforceStatus() === "unavailable" ? " - unavailable" : " (Free + Credits)"}
                  </option>
                </select>
                {imageProvider === "puter" && (
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      resetPuterSession();
                      setPuterModelsLoaded(false);
                      fetchPuterImageModels().then(() => {
                        setPuterModelsLoaded(true);
                      });
                    }}
                    title="Reset provider session"
                    data-testid="button-reset-provider-session"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </Button>
                )}
              </div>
              
              {/* Pollinations model selector */}
              {imageProvider === "pollinations" && pollinationsModels.length > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-primary/70">Model:</span>
                    <select
                      value={selectedPollinationsModel}
                      onChange={(e) => setSelectedPollinationsModel(e.target.value)}
                      className="px-2 py-1 rounded bg-primary/20 border border-primary/30 text-xs text-primary focus:outline-none focus:ring-1 focus:ring-primary max-w-[220px]"
                      data-testid="select-pollinations-model"
                    >
                      <optgroup label="Free">
                        {pollinationsModels.filter(m => !m.paidOnly).map((model) => (
                          <option key={model.id} value={model.id} title={model.description}>
                            {model.description}
                          </option>
                        ))}
                      </optgroup>
                      {pollinationsModels.some(m => m.paidOnly) && (
                        <optgroup label="Paid (pollen credits required)">
                          {pollinationsModels.filter(m => m.paidOnly).map((model) => (
                            <option key={model.id} value={model.id} title={model.description}>
                              {model.description} [Paid]
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    {isPollinationsUsingFallback() && (
                      <span className="text-xs text-yellow-500" title="API unreachable, using known models">(offline mode)</span>
                    )}
                  </div>
                </div>
              )}

              {/* Pollinations account status */}
              {imageProvider === "pollinations" && (
                <div className="w-full mt-1 text-xs" data-testid="pollinations-status-panel">
                  {pollinationsAccountLoading ? (
                    <span className="text-primary/50">Checking balance...</span>
                  ) : pollinationsBalance !== null ? (
                    <span className={
                      imagesRemaining !== null && imagesRemaining < 10
                        ? "text-red-400"
                        : imagesRemaining !== null && imagesRemaining < 50
                          ? "text-yellow-400"
                          : "text-primary/60"
                    }
                    data-testid="pollinations-balance-display"
                    >
                      {imagesRemaining !== null
                        ? `~${imagesRemaining.toLocaleString()} images remaining`
                        : `Balance: ${pollinationsBalance.toFixed(4)} pollen`}
                      {pollinationsTier ? ` | Tier: ${pollinationsTier}` : ""}
                      {pollinationsNextReset ? ` | Refills in ${formatResetTime(pollinationsNextReset)}` : ""}
                      {selectedModelData?.paidOnly ? " | This model uses paid credits" : ""}
                      {imagesRemaining !== null && imagesRemaining < 10 && imagesRemaining > 0 && (
                        selectedPollinationsModel === "flux"
                          ? " | Very low"
                          : " | Very low — Flux Schnell uses the least pollen"
                      )}
                      {imagesRemaining === 0 && " | No capacity — wait for reset or switch provider"}
                    </span>
                  ) : (
                    <span className="text-primary/40">Balance unavailable</span>
                  )}
                </div>
              )}
              
              {/* API.Airforce model selector with categories */}
              {imageProvider === "airforce" && airforceModelCategories.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-primary/70">Model:</span>
                  <select
                    value={selectedAirforceModel}
                    onChange={(e) => setSelectedAirforceModel(e.target.value)}
                    className="px-2 py-1 rounded bg-primary/20 border border-primary/30 text-xs text-primary focus:outline-none focus:ring-1 focus:ring-primary max-w-[200px]"
                    data-testid="select-airforce-model"
                  >
                    {airforceModelCategories.map((category) => (
                      <optgroup key={category.name} label={category.name}>
                        {category.models.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.id}{model.isFree ? "" : ` (${model.pricePerMillion}/M)`}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}

              {/* Puter.js model selector with categories */}
              {imageProvider === "puter" && puterModelCategories.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-primary/70">Model:</span>
                  <select
                    value={selectedPuterModel}
                    onChange={(e) => setSelectedPuterModel(e.target.value)}
                    className="px-2 py-1 rounded bg-primary/20 border border-primary/30 text-xs text-primary focus:outline-none focus:ring-1 focus:ring-primary max-w-[200px]"
                    data-testid="select-puter-model"
                  >
                    {puterModelCategories.map((category) => (
                      <optgroup key={category.name} label={category.name}>
                        {category.models.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}
              
            </div>
          </div>
        )}

        {/* Model selector + input row - stacked on mobile, row on desktop */}
        <div className="relative flex flex-col sm:flex-row sm:items-end gap-2 sm:gap-3">
          {/* Model selector dropdown - full width on mobile */}
          <div className="w-full sm:w-auto sm:mb-1">
            <select
              value={selectedModel}
              onChange={(e) => onModelChange(e.target.value as ModelId)}
              disabled={disabled}
              className="w-full sm:w-auto px-4 py-2 rounded-lg bg-muted border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed"
              data-testid="select-model"
            >
              {availableModels.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>
          </div>

          {/* Main input area */}
          <div className="flex-1 flex items-end gap-2">
            {/* File button */}
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleFileSelect}
              accept=".pdf,.txt,.doc,.docx,.md,.json,.csv,image/*"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled}
              className="shrink-0 mb-0.5"
              data-testid="button-file-upload"
            >
              <Paperclip className="w-5 h-5" />
            </Button>

            {/* Image generation button */}
            <Button
              type="button"
              variant={imageMode ? "default" : "ghost"}
              size="icon"
              onClick={toggleImageMode}
              disabled={disabled}
              className="shrink-0 mb-0.5"
              data-testid="button-image-mode"
            >
              <ImageIcon className="w-5 h-5" />
            </Button>

            {/* Textarea */}
            <div className="relative flex-1">
              <Textarea
                ref={textareaRef}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={pendingFile ? "Add a message about this file..." : "Message KyrosAI... (use /img for images)"}
                disabled={disabled}
                className="resize-none min-h-[48px] max-h-40 pr-12 text-base scrollbar-thin"
                rows={1}
              />
            </div>

            {/* Send/Stop button */}
            {isGenerating ? (
              <Button
                type="button"
                size="icon"
                variant="destructive"
                onClick={onStop}
                className="shrink-0 mb-0.5"
                data-testid="button-stop-generation"
              >
                <Square className="w-4 h-4 fill-current" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={(!message.trim() && !pendingFile) || disabled}
                className="shrink-0 mb-0.5 animate-pulse-glow disabled:animate-none"
                data-testid="button-send-message"
              >
                <Send className="w-5 h-5" />
              </Button>
            )}
          </div>
        </div>

        {/* Hint text */}
        <p className="text-xs text-muted-foreground/60 mt-2 text-center hidden md:block">
          Press Enter to send • Shift+Enter for new line • Click <ImageIcon className="inline w-3 h-3" /> for images
        </p>
      </form>
      
      {/* Paste popup */}
      <PastePopup
        content={pastedContent}
        onConfirm={handlePasteConfirm}
        onCancel={handlePasteCancel}
        existingAttachmentCount={attachments.length}
      />
      
      {/* Image prompt detection dialog */}
      <ImagePromptDialog
        isOpen={showImagePromptDialog}
        prompt={pendingImagePrompt}
        onGenerateImage={handleImagePromptConfirm}
        onSendAsText={handleImagePromptSendAsText}
      />
    </div>
  );
}