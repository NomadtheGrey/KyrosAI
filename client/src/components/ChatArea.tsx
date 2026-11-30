import { useState, useRef, useEffect, useCallback } from "react";
import { useApp } from "@/context/AppContext";
import { ChatMessage } from "./ChatMessage";
import { ChatInput, type ImageGenerateOptions } from "./ChatInput";
import { TypingIndicator } from "./TypingIndicator";
import { EmptyState } from "./EmptyState";
import { Button } from "@/components/ui/button";
import { ArrowDown } from "lucide-react";
import { getRealResponse, fetchGroqModels, AVAILABLE_MODELS, type GroqModel, type ModelId, getDefaultModel, isVisionModel, setPendingVisionImage, getPendingVisionImage, getBestVisionModel } from "@/lib/groqAI";
import { fetchPuterImageModels, getCachedImageModels, type PuterImageModel } from "@/lib/puterAI";
import { generatePollinationsImage, getSelectedPollinationsModel, getImageProvider, getCachedPollinationsModels, type ImageGenerationResult, type ImageProvider } from "@/lib/pollinations";
import { getSelectedPuterModel, getCachedImageModels as getCachedPuterModels } from "@/lib/puterAI";
import { generateAirforceImage, getSelectedAirforceModel } from "@/lib/airforce";
import { useToast } from "@/hooks/use-toast";
import { useProjectAttachments } from "./ProjectAttachments";


export function ChatArea() {
  const {
    state,
    addMessage,
    updateMessage,
    updateMessageLocal,
    addConversation,
    updateConversationTitle,
    getCurrentMessages,
  } = useApp();
  
  const { toast } = useToast();

  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<number | null>(null);
  const [routingBanner, setRoutingBanner] = useState<string | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [currentModel, setCurrentModel] = useState<ModelId>(getDefaultModel());
  const [availableTextModels, setAvailableTextModels] = useState<GroqModel[]>([]);
  const [availableImageModels, setAvailableImageModels] = useState<PuterImageModel[]>([]);
  const [attachments, setAttachments] = useState<Array<{url: string, name: string, type: 'image' | 'text'}>>([]);
  const attachmentsRef = useRef<Array<{url: string, name: string, type: 'image' | 'text'}>>([]);
  const [lastGeneratedImage, setLastGeneratedImage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const refreshPollinationsAccountRef = useRef<(() => Promise<void>) | null>(null);
  
  // Keep ref in sync with state to avoid closure issues
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);
  
  // Get project-level attachments for AI context
  const projectAttachments = useProjectAttachments(state.currentProjectId);

  useEffect(() => {
    fetchGroqModels().then(models => {
      setAvailableTextModels(models);
      // Set default to the best available model (first in smart-sorted list)
      if (models.length > 0) {
        setCurrentModel(models[0].id);
        console.log("[Models] Default model set to:", models[0].id);
      }
    });
    fetchPuterImageModels().then(setAvailableImageModels);
  }, []);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const messages = getCurrentMessages();

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
  }, []);

  const handleImageGeneration = async (conversationId: number, options: ImageGenerateOptions) => {
    const { prompt, provider, model } = options;
    
    if (!prompt) {
      await addMessage(conversationId, "assistant", "Please provide a description for the image.");
      setIsGenerating(false);
      return;
    }

    let result: ImageGenerationResult;

    try {
      if (provider === "pollinations") {
        // Use first available model from dynamic list if no model specified
        const cachedModels = getCachedPollinationsModels();
        const defaultModel = cachedModels.length > 0 ? cachedModels[0].id : "flux";
        const modelName = model || defaultModel;
        setRoutingBanner(`Generating with ${modelName} (Pollinations)...`);
        result = await generatePollinationsImage(prompt, { model: modelName });
        console.log(`[Image] Generated with ${result.provider} using model: ${result.model}`);
      } else if (provider === "airforce") {
        const modelName = model || "dirtberry";
        setRoutingBanner(`Generating with ${modelName} (API.Airforce)...`);
        result = await generateAirforceImage(prompt, modelName);
        console.log(`[Image] Generated with ${result.provider} using model: ${result.model}`);
      } else {
        // Puter.js provider - use first available model from dynamic list
        const cachedModels = getCachedPuterModels();
        const defaultModel = cachedModels.length > 0 ? cachedModels[0].id : "togetherai:black-forest-labs/flux.1-schnell";
        const puterModel = model || defaultModel;
        const displayName = puterModel.includes(":") ? puterModel.split(":")[1]?.split("/").pop() || puterModel : puterModel;
        setRoutingBanner(`Generating with ${displayName} (Puter.js)...`);
        
        if (typeof puter === "undefined" || !puter.ai?.txt2img) {
          throw new Error("Puter.js is not loaded. Please refresh the page and try again.");
        }

        // Check if user is signed in and wait for authentication if needed
        if (puter.auth && !puter.auth.isSignedIn()) {
          setRoutingBanner("Signing in to Puter.js...");
          try {
            await puter.auth.signIn();
            console.log("[Puter.js] User signed in successfully");
          } catch (authErr) {
            console.error("[Puter.js] Authentication failed:", authErr);
            throw new Error("Puter.js authentication was cancelled or failed. Please try again.");
          }
          setRoutingBanner(`Generating with ${puterModel} (Puter.js)...`);
        }

        const imageElement = await puter.ai.txt2img(prompt, {
          model: puterModel,
          test_mode: false
        } as any);

        if (!imageElement) {
          throw new Error("Image generation returned empty result");
        }

        let imageUrl: string;
        if (imageElement instanceof HTMLImageElement) {
          if (!imageElement.complete || !imageElement.src) {
            await new Promise<void>((resolve, reject) => {
              const timeout = setTimeout(() => reject(new Error("Image load timeout")), 60000);
              imageElement.onload = () => { clearTimeout(timeout); resolve(); };
              imageElement.onerror = () => { clearTimeout(timeout); reject(new Error("Failed to load generated image")); };
            });
          }
          imageUrl = imageElement.src;
        } else if (typeof imageElement === "object" && imageElement !== null) {
          const obj = imageElement as Record<string, any>;
          if ("src" in obj) imageUrl = obj.src;
          else if ("url" in obj) imageUrl = obj.url;
          else if ("data" in obj) imageUrl = `data:image/png;base64,${obj.data}`;
          else throw new Error("Unexpected response format from image generation");
        } else if (typeof imageElement === "string") {
          const strEl = imageElement as string;
          imageUrl = strEl.startsWith("data:") ? strEl : `data:image/png;base64,${strEl}`;
        } else {
          throw new Error("Unexpected response format from image generation");
        }
        
        result = { url: imageUrl, model: puterModel, provider: "Puter.js" };
        console.log(`[Image] Generated with ${result.provider} using model: ${result.model}`);
      }

      if (!result.url) {
        throw new Error("Generated image has no URL");
      }

      // Store image with model attribution
      await addMessage(conversationId, "assistant", `![${prompt}](${result.url})`, {
        isImage: true,
        imagePrompt: prompt,
        imageUrl: result.url,
        imageModel: result.model,
        imageProvider: result.provider,
      });
      
      // Store generated image for potential follow-up vision analysis
      setLastGeneratedImage(result.url);
    } catch (err: any) {
      console.error("Image generation error:", err);
      // Ensure errorMsg is always a string (err.error could be an object)
      let errorMsg = err?.message || 
        (typeof err?.error === 'string' ? err.error : err?.error?.message || err?.error?.code) || 
        "Unknown error occurred";
      if (typeof errorMsg !== 'string') {
        errorMsg = JSON.stringify(errorMsg);
      }
      const errorLower = errorMsg.toLowerCase();
      
      const fallbackSuggestion = (err as any)?.fallbackSuggestion;
      
      // User-friendly error messages based on provider and error type
      let friendlyMessage = errorMsg;
      let toastMessage: string | null = null;

      if (provider === "puter") {
        const isAuthError = 
          errorMsg.includes("401") || 
          errorLower.includes("unauthorized") || 
          errorLower.includes("auth") ||
          errorLower.includes("insufficient_funds") ||
          (err?.status === 401) || (err?.statusCode === 401) || (err?.status === 402);

        if (isAuthError || errorLower.includes("insufficient_funds")) {
          friendlyMessage = "Puter.js free credits exhausted for this session.";
          toastMessage = "Try the Reset Session button next to the provider dropdown, or switch to Pollinations.";
        } else if (errorLower.includes("model") && (errorLower.includes("invalid") || errorLower.includes("not found"))) {
          friendlyMessage = "The selected Puter.js model is not available. Try selecting a different model.";
          toastMessage = "Model names may have changed. Try a FLUX or Stable Diffusion model.";
        } else if (errorLower.includes("timeout") || errorLower.includes("network")) {
          friendlyMessage = "Connection to Puter.js timed out.";
          toastMessage = "Check your internet connection or try Pollinations instead.";
        }
      } else if (provider === "airforce") {
        if (errorLower.includes("rate limit") || errorLower.includes("per minute")) {
          friendlyMessage = errorMsg;
          toastMessage = "Free models on API.Airforce are limited to 1 request per minute.";
        } else if (errorLower.includes("invalid") || errorLower.includes("api key") || errorLower.includes("key is")) {
          friendlyMessage = "API.Airforce key issue.";
          toastMessage = "Check your AIRFORCE_API_KEY in app secrets.";
        } else if (errorLower.includes("not configured") || errorLower.includes("needs key")) {
          friendlyMessage = "API.Airforce is not set up.";
          toastMessage = "Add an AIRFORCE_API_KEY to your app secrets. Free keys at panel.api.airforce";
        }
      } else if (provider === "pollinations") {
        if (errorLower.includes("depleted") || errorLower.includes("pollen balance")) {
          friendlyMessage = errorMsg; // Already a clear user-facing message from the server
          toastMessage = "Pollen refills 0.01/hour (max 0.24). You can still generate images with Puter.js for free.";
        } else if (errorLower.includes("timeout") || errorLower.includes("network") || errorLower.includes("failed to fetch")) {
          friendlyMessage = "Pollinations service is temporarily unavailable.";
          toastMessage = "The service may be experiencing high load. Try again in a moment.";
        } else if (errorLower.includes("rate limit") || errorLower.includes("429")) {
          friendlyMessage = "Too many requests to Pollinations.";
          toastMessage = "Please wait a few seconds before generating another image.";
        } else if (errorLower.includes("502") || errorLower.includes("503") || errorLower.includes("504") || errorLower.includes("bad gateway") || errorLower.includes("service unavailable")) {
          friendlyMessage = "Pollinations servers are temporarily overloaded.";
          toastMessage = "The service is experiencing high demand. Please try again in a moment.";
        } else if (errorLower.includes("api key not configured") || errorLower.includes("needs api key")) {
          friendlyMessage = "Pollinations now requires an API key. Get a free one at enter.pollinations.ai";
          toastMessage = "Add a POLLINATIONS_API_KEY to your app secrets, or use Puter.js instead.";
        } else if (errorLower.includes("api error") || errorLower.includes("temporary")) {
          friendlyMessage = "Pollinations encountered an issue.";
          toastMessage = "Try again or switch to Puter.js.";
        }
      }
      
      // Show toast with helpful suggestion
      if (toastMessage || fallbackSuggestion) {
        toast({
          title: "Image Generation Issue",
          description: toastMessage || fallbackSuggestion,
          duration: 8000,
        });
      }

      await addMessage(conversationId, "assistant", `Image generation failed: ${friendlyMessage}`);
    }

    setRoutingBanner(null);
    setIsGenerating(false);
    // Refresh Pollinations balance after every generation so the display stays current
    if (provider === "pollinations") {
      refreshPollinationsAccountRef.current?.().catch(() => {});
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const isNearBottom =
      target.scrollHeight - target.scrollTop - target.clientHeight < 200;
    setShowScrollButton(!isNearBottom);
  };

  const handleSendMessage = async (content: string) => {
    let conversationId = state.currentConversationId;
    if (!conversationId && state.currentProjectId) {
      const conv = await addConversation(state.currentProjectId, "New Chat");
      conversationId = conv.id;
    }

    if (!conversationId) return;

    // Extract text content from any text file attachments
    // Use ref to get latest attachments (avoids React closure issues)
    const currentAttachments = attachmentsRef.current;
    let messageContent = content;
    const textAttachments = currentAttachments.filter(a => a.type === 'text');
    if (textAttachments.length > 0) {
      const textContents: string[] = [];
      for (const attachment of textAttachments) {
        try {
          // Decode base64 data URL to text
          const base64Match = attachment.url.match(/^data:[^;]+;base64,(.+)$/);
          if (base64Match) {
            const decoded = atob(base64Match[1]);
            textContents.push(`--- File: ${attachment.name} ---\n${decoded}`);
          }
        } catch (err) {
          console.error("Failed to decode text attachment:", attachment.name, err);
        }
      }
      if (textContents.length > 0) {
        messageContent = `[ATTACHED FILES]\n${textContents.join("\n\n")}\n[END ATTACHED FILES]\n\nUser message: ${content}`;
      }
    }
    
    // Capture image attachment for vision BEFORE clearing
    const imageAttachmentForVision = currentAttachments.find(a => a.type === 'image');
    
    // Clear all attachments now that we've captured what we need
    setAttachments([]);
    attachmentsRef.current = [];

    // Store the message with file content included (matches what's sent to AI)
    // Display just the user's input for cleaner UI, but include note about attachments
    const displayContent = textAttachments.length > 0 
      ? `${content}\n\n[📎 ${textAttachments.length} file(s) attached]`
      : content;
    await addMessage(conversationId, "user", displayContent);

    if (messages.length === 0) {
      const title = content.slice(0, 50) + (content.length > 50 ? "..." : "");
      await updateConversationTitle(conversationId, title);
    }

    setIsGenerating(true);

    // /img handling - check if message starts with /img command
    // Uses the same provider/model selection as the image button (reads from localStorage)
    if (content.toLowerCase().startsWith("/img ")) {
      const prompt = content.slice(5).trim();
      const selectedProvider = getImageProvider();
      let selectedModel: string;
      switch (selectedProvider) {
        case "pollinations":
          selectedModel = getSelectedPollinationsModel();
          break;
        case "puter":
          selectedModel = getSelectedPuterModel();
          break;
        case "airforce":
          selectedModel = getSelectedAirforceModel();
          break;
        default:
          selectedModel = getSelectedPollinationsModel();
      }
      await handleImageGeneration(conversationId, {
        prompt,
        provider: selectedProvider,
        model: selectedModel,
      });
      return;
    }

    // Determine if we have an image to analyze
    let imageForVision: string | null = null;
    
    // Check for attached image first (captured earlier before clearing)
    if (imageAttachmentForVision) {
      imageForVision = imageAttachmentForVision.url;
      console.log("[Vision] Using attached image for analysis, model:", currentModel, "isVision:", isVisionModel(currentModel));
    }
    // Check if user is asking about the last generated image
    else if (lastGeneratedImage && (
      content.toLowerCase().includes("this image") ||
      content.toLowerCase().includes("the image") ||
      content.toLowerCase().includes("that image") ||
      content.toLowerCase().includes("analyze") ||
      content.toLowerCase().includes("describe") ||
      content.toLowerCase().includes("what") ||
      content.toLowerCase().includes("tell me about")
    )) {
      imageForVision = lastGeneratedImage;
      console.log("[Vision] Using last generated image for analysis");
    }

    // Auto-switch to vision model if we have an image but current model doesn't support vision
    let modelToUse = currentModel;
    if (imageForVision && !isVisionModel(currentModel)) {
      const bestVision = getBestVisionModel(availableTextModels);
      if (bestVision) {
        console.log("[Vision] Auto-switching from", currentModel, "to vision model:", bestVision.id);
        modelToUse = bestVision.id;
        setCurrentModel(bestVision.id);
      } else {
        console.warn("[Vision] No vision model available, image will be ignored");
      }
    }

    // Regular Groq text response
    const assistantMessage = await addMessage(conversationId, "assistant", "");
    setStreamingMessageId(assistantMessage.id);

    // Build system context from project attachments
    let systemContext = "";
    if (projectAttachments.length > 0) {
      const textAttachments = projectAttachments.filter(a => a.type !== "image");
      if (textAttachments.length > 0) {
        systemContext = "PROJECT CONTEXT:\n" + textAttachments.map(a => 
          `--- ${a.name} ---\n${a.content}`
        ).join("\n\n") + "\n\n---\n\n";
      }
    }

    const historyForAPI = [
      // Add system context as first message if available
      ...(systemContext ? [{ role: "system" as const, content: systemContext }] : []),
      ...messages,
      { role: "user", content: messageContent },
    ];

    let currentContent = "";
    let assistantMsgId = assistantMessage.id;

    // Create abort controller for this request
    abortControllerRef.current = new AbortController();

    try {
      await getRealResponse(
        historyForAPI,
        modelToUse,
        (token: string) => {
          currentContent += token;
          // Use local-only update during streaming (no API call) to prevent race conditions
          updateMessageLocal(assistantMsgId, currentContent);
        },
        (banner: string) => setRoutingBanner(banner),
        async (newModel: ModelId, reason: string) => {
          setCurrentModel(newModel);
          const modelName = availableTextModels.find(m => m.id === newModel)?.name || newModel;
          await addMessage(conversationId!, "assistant", `Model switched to ${modelName}: ${reason}`, {
            routingBanner: "Model switched",
          });
        },
        imageForVision,
        abortControllerRef.current.signal
      );
      
      // Persist the final streamed content to the database once streaming is complete
      if (currentContent) {
        await updateMessage(assistantMsgId, currentContent);
      }
    } catch (error: any) {
      // Handle abort gracefully
      if (error.name === 'AbortError') {
        console.log("[AI] Request was cancelled by user");
        // Keep whatever content was streamed so far
        if (currentContent) {
          await updateMessage(assistantMsgId, currentContent + "\n\n*[Stopped by user]*");
        } else {
          await updateMessage(assistantMsgId, "*[Request cancelled]*");
        }
      } else {
        console.error("Groq error:", error);
        // Use updateMessage for error case to persist the error message
        await updateMessage(assistantMsgId, "Sorry, something went wrong. Check console.");
      }
    }

    abortControllerRef.current = null;
    setStreamingMessageId(null);
    setRoutingBanner(null);
    setIsGenerating(false);
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const handleFileUpload = async (file: File) => {
    const isImage = file.type.startsWith("image/");
    
    // Convert file to base64 data URL
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        // Add to attachments array
        const attachmentType: 'image' | 'text' = isImage ? 'image' : 'text';
        const newAttachment = { 
          url: dataUrl, 
          name: file.name, 
          type: attachmentType
        };
        // Update both ref (immediate) and state (for UI re-render)
        attachmentsRef.current = [...attachmentsRef.current, newAttachment];
        setAttachments(attachmentsRef.current);
        
        // Create conversation if needed
        let conversationId = state.currentConversationId;
        if (!conversationId && state.currentProjectId) {
          const conv = await addConversation(state.currentProjectId, isImage ? "Image Analysis" : "File Upload");
          conversationId = conv.id;
        }
        if (!conversationId) return;
        
        if (isImage) {
          // Check if current model supports vision
          if (!isVisionModel(currentModel)) {
            // Find the best vision model and switch to it
            const visionModel = getBestVisionModel(availableTextModels);
            if (visionModel) {
              addMessage(conversationId, "assistant", 
                `Image attached: ${file.name}. I've switched to ${visionModel.name} for image analysis. Ask me anything about this image!`
              );
              setCurrentModel(visionModel.id);
            } else {
              addMessage(conversationId, "assistant", 
                `Image attached: ${file.name}. No vision models available. Try refreshing the page.`
              );
            }
          } else {
            addMessage(conversationId, "assistant", 
              `Image attached: ${file.name}. Ask me anything about this image!`
            );
          }
        } else {
          // Text file attached - confirm it
          addMessage(conversationId, "assistant", 
            `File attached: ${file.name}. I'll read its contents when you send your next message. What would you like to know about this file?`
          );
        }
      }
    };
    reader.readAsDataURL(file);
  };
  
  const handleRemoveAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };
  
  const handleAddAttachment = (attachment: {url: string, name: string, type: 'image' | 'text'}) => {
    setAttachments(prev => [...prev, attachment]);
  };

  const handleImageRequest = async (options: ImageGenerateOptions) => {
    let conversationId = state.currentConversationId;
    if (!conversationId && state.currentProjectId) {
      const conv = await addConversation(state.currentProjectId, "Image Generation");
      conversationId = conv.id;
    }
    if (!conversationId) return;

    const userMessage = `Generate image: ${options.prompt}`;
    await addMessage(conversationId, "user", userMessage);
    setIsGenerating(true);
    await handleImageGeneration(conversationId, options);
  };

  if (!state.currentProjectId) {
    return <EmptyState type="no-project" />;
  }

  return (
    <div className="flex flex-col h-full">
      <div
        ref={scrollAreaRef}
        className="flex-1 overflow-y-auto scrollbar-thin"
        onScroll={handleScroll}
      >
        <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
          {messages.length === 0 && !isGenerating ? (
            <EmptyState type="no-messages" />
          ) : (
            <>
              {messages.map((message) => (
                <ChatMessage
                  key={message.id}
                  message={message}
                  isStreaming={message.id === streamingMessageId}
                />
              ))}
              {isGenerating && <TypingIndicator routingBanner={routingBanner || undefined} />}
            </>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {showScrollButton && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10">
          <Button variant="secondary" size="icon" onClick={() => scrollToBottom()} className="rounded-full shadow-lg">
            <ArrowDown className="w-4 h-4" />
          </Button>
        </div>
      )}

      <ChatInput
        onSendMessage={handleSendMessage}
        onFileUpload={handleFileUpload}
        onImageGenerate={handleImageRequest}
        disabled={isGenerating}
        isGenerating={isGenerating}
        onStop={handleStopGeneration}
        selectedModel={currentModel}
        onModelChange={setCurrentModel}
        availableModels={availableTextModels.length > 0 ? availableTextModels : AVAILABLE_MODELS}
        attachments={attachments}
        onRemoveAttachment={handleRemoveAttachment}
        onAddAttachment={handleAddAttachment}
        lastGeneratedImage={lastGeneratedImage}
        refreshAccountRef={refreshPollinationsAccountRef}
      />
    </div>
  );
}