// src/lib/groqAI.ts
// Central AI service — handles Groq calls with model selection and rate-limit fallback

import { Message } from "@shared/schema";

// Dynamic model type
export interface GroqModel {
  id: string;
  name: string;
  context_window?: number;
  owned_by?: string;
  isVision?: boolean;
  score?: number; // Computed capability score for sorting
}

// Vision model detection - check for vision-capable model identifiers
export function isVisionModel(modelId: string): boolean {
  const modelLower = modelId.toLowerCase();
  return modelLower.includes("vision") ||
         modelLower.includes("scout") ||
         modelLower.includes("4o") || // GPT-4o style
         modelLower.includes("gemini");
}

// Extract model family version (e.g., "llama-4" -> 4, "llama-3.3" -> 3.3)
function extractModelVersion(modelId: string): number {
  const id = modelId.toLowerCase();
  
  // Match patterns like "llama-4", "llama4", "llama-3.3", "gpt-4"
  const versionMatch = id.match(/(?:llama|gpt|gemini|claude|mistral|mixtral)[-_]?(\d+(?:\.\d+)?)/);
  if (versionMatch) {
    return parseFloat(versionMatch[1]);
  }
  
  // Check for version numbers anywhere
  const anyVersion = id.match(/(\d+(?:\.\d+)?)/);
  if (anyVersion) {
    return parseFloat(anyVersion[1]);
  }
  
  return 0;
}

// Extract model size in billions (e.g., "70b" -> 70, "8b" -> 8)
function extractModelSize(modelId: string): number {
  const id = modelId.toLowerCase();
  const sizeMatch = id.match(/(\d+)b/);
  return sizeMatch ? parseInt(sizeMatch[1]) : 0;
}

// Compute capability score for smart sorting (higher = better)
function getModelScore(model: GroqModel): number {
  const id = model.id.toLowerCase();
  let score = 0;
  
  // Base score from model family version (Llama 4 > Llama 3.3 > Llama 3.2, etc.)
  const version = extractModelVersion(model.id);
  score += version * 100;
  
  // Bonus for model size (larger models generally more capable)
  const size = extractModelSize(model.id);
  score += size;
  
  // Bonus for context window (normalized)
  if (model.context_window) {
    score += Math.log10(model.context_window) * 10;
  }
  
  // Prefer non-preview/experimental models
  if (id.includes("preview") || id.includes("experimental")) {
    score -= 20;
  }
  
  // Prefer versatile/instruct models
  if (id.includes("versatile") || id.includes("instruct")) {
    score += 15;
  }
  
  // Slight penalty for "instant" models (faster but less capable)
  if (id.includes("instant")) {
    score -= 10;
  }
  
  return score;
}

// Smart sort models by capability
function smartSortModels(models: GroqModel[]): GroqModel[] {
  return models
    .map(m => ({ ...m, score: getModelScore(m) }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));
}

// Get best vision model from list
export function getBestVisionModel(models: GroqModel[]): GroqModel | undefined {
  const visionModels = models.filter(m => m.isVision);
  if (visionModels.length === 0) return undefined;
  return smartSortModels(visionModels)[0];
}

// Get best text model from list (non-vision)
export function getBestTextModel(models: GroqModel[]): GroqModel | undefined {
  const textModels = models.filter(m => !m.isVision);
  if (textModels.length === 0) return models[0]; // Fallback to any model
  return smartSortModels(textModels)[0];
}

// Image content type for vision API
export interface ImageContent {
  type: "image_url";
  image_url: {
    url: string;
  };
}

export interface TextContent {
  type: "text";
  text: string;
}

export type MessageContent = string | (TextContent | ImageContent)[];

// Cache for fetched models
let cachedModels: GroqModel[] | null = null;
let modelsFetchPromise: Promise<GroqModel[]> | null = null;

// Fetch available models from Groq API with smart sorting
export async function fetchGroqModels(): Promise<GroqModel[]> {
  if (cachedModels) return cachedModels;
  if (modelsFetchPromise) return modelsFetchPromise;

  modelsFetchPromise = (async () => {
    const apiKey = import.meta.env.VITE_GROQ_API_KEY;
    if (!apiKey) {
      console.warn("No Groq API key, using fallback models");
      return FALLBACK_MODELS;
    }

    try {
      const response = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { "Authorization": `Bearer ${apiKey}` },
      });
      
      if (!response.ok) {
        console.warn("Failed to fetch Groq models, using fallback");
        return FALLBACK_MODELS;
      }

      const data = await response.json();
      const rawModels: GroqModel[] = data.data
        .filter((m: any) => m.id && !m.id.includes("whisper") && !m.id.includes("tts"))
        .map((m: any) => ({
          id: m.id,
          name: formatModelName(m.id),
          context_window: m.context_window,
          owned_by: m.owned_by,
          isVision: isVisionModel(m.id),
        }));

      // Smart sort by capability score
      const sortedModels = smartSortModels(rawModels);
      
      console.log("[Models] Fetched and sorted", sortedModels.length, "models. Best:", sortedModels[0]?.id);

      cachedModels = sortedModels.length > 0 ? sortedModels : FALLBACK_MODELS;
      return cachedModels;
    } catch (err) {
      console.warn("Error fetching Groq models:", err);
      return FALLBACK_MODELS;
    }
  })();

  return modelsFetchPromise;
}

// Format model ID into readable name
function formatModelName(id: string): string {
  return id
    .replace(/^meta-llama\//i, "") // Remove meta-llama/ prefix
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c: string) => c.toUpperCase());
}

// Fallback models if API fetch fails (generic, likely to be available)
const FALLBACK_MODELS: GroqModel[] = [
  { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B Versatile", isVision: false, context_window: 128000 },
  { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B Instant", isVision: false, context_window: 128000 },
];

// Legacy export for backward compatibility
export const AVAILABLE_MODELS = FALLBACK_MODELS;

export type ModelId = string;

// Dynamic default - will be updated when models are fetched
let dynamicDefaultModel: ModelId | null = null;

export function getDefaultModel(): ModelId {
  if (dynamicDefaultModel) return dynamicDefaultModel;
  if (cachedModels && cachedModels.length > 0) return cachedModels[0].id;
  return FALLBACK_MODELS[0].id;
}

export function setDefaultModel(modelId: ModelId) {
  dynamicDefaultModel = modelId;
}

// Legacy constant (prefer getDefaultModel() for dynamic behavior)
export const DEFAULT_MODEL: ModelId = FALLBACK_MODELS[0].id;

// Limit context to prevent 413 Payload Too Large errors and reduce token usage
// Default to 6 messages to stay well under rate limits (tokens per minute)
function limitContext(messages: any[], maxMessages = 6): any[] {
  if (messages.length <= maxMessages) return messages;
  const hasSystem = messages[0]?.role === 'system';
  if (hasSystem) {
    return [messages[0], ...messages.slice(-maxMessages + 1)];
  }
  return messages.slice(-maxMessages);
}
// Attached image for vision analysis
let pendingVisionImage: string | null = null;

export function setPendingVisionImage(imageUrl: string | null) {
  pendingVisionImage = imageUrl;
}

export function getPendingVisionImage(): string | null {
  return pendingVisionImage;
}

export async function getRealResponse(
  messages: any[],
  selectedModel: ModelId,
  onToken: (token: string) => void,
  onRoutingBanner: (banner: string) => void,
  onModelSwitch?: (newModel: ModelId, reason: string) => void,
  imageUrl?: string | null,
  abortSignal?: AbortSignal
): Promise<void> {
  if (!messages || messages.length === 0) return;

  let currentModel = selectedModel;
  const hasImage = imageUrl || pendingVisionImage;
  const useVision = hasImage && isVisionModel(selectedModel);
  
  console.log("[Vision API] hasImage:", !!hasImage, "model:", selectedModel, "isVision:", isVisionModel(selectedModel), "useVision:", useVision);

  const tryRequest = async (modelId: ModelId, contextLimit = 10) => {
    const models = cachedModels || FALLBACK_MODELS;
    const modelName = models.find(m => m.id === modelId)?.name || modelId;
    
    if (hasImage && isVisionModel(modelId)) {
      onRoutingBanner(`Analyzing image with ${modelName}...`);
    } else {
      onRoutingBanner(`Thinking with ${modelName}...`);
    }

    const apiKey = import.meta.env.VITE_GROQ_API_KEY;
    if (!apiKey) throw new Error("Missing Groq API key");

    // Helper to strip base64 image data from content to prevent token explosion
    const stripBase64Images = (content: string): string => {
      if (!content || typeof content !== 'string') return content;
      // Replace base64 data URLs with placeholder
      return content.replace(/data:image\/[^;]+;base64,[A-Za-z0-9+/=]+/g, '[Image]');
    };

    // Format messages - handle vision content for the last user message if image attached
    const cleanMessages = limitContext(messages.map((m, idx) => {
      const isLastUserMessage = m.role === "user" && idx === messages.length - 1;
      const attachImage = isLastUserMessage && hasImage && isVisionModel(modelId);
      
      if (attachImage) {
        // Format for vision API with multimodal content
        const imgUrl = imageUrl || pendingVisionImage;
        return {
          role: m.role,
          content: [
            { type: "text", text: stripBase64Images(typeof m.content === "string" ? m.content : "") },
            { type: "image_url", image_url: { url: imgUrl } }
          ]
        };
      }
      
      return {
        role: m.role,
        content: stripBase64Images(typeof m.content === "string" ? m.content : ""),
      };
    }).filter(m => {
      if (Array.isArray(m.content)) {
        return m.content.some((c: any) => c.type === "text" && c.text.trim() !== "") || 
               m.content.some((c: any) => c.type === "image_url");
      }
      return m.content.trim() !== "";
    }), contextLimit);
    
    // Clear pending image after use
    if (pendingVisionImage) {
      pendingVisionImage = null;
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: modelId,
        messages: cleanMessages,
        temperature: 0.7,
        stream: true,
      }),
      signal: abortSignal,
    });

if (!response.ok) {
  const errorText = await response.text();
  console.log("[Groq API Error]", errorText);
  
  let errorObj: any = null;
  try {
    errorObj = JSON.parse(errorText);
  } catch {}
  
  if (errorObj?.error?.code === "context_length_exceeded") {
    const err = new Error("Context length exceeded");
    (err as any).code = "context_length_exceeded";
    throw err;
  }
  
  // Handle decommissioned/deprecated models
  if (errorObj?.error?.code === "model_decommissioned" || 
      errorObj?.error?.code === "model_not_found" ||
      errorObj?.error?.message?.includes("decommissioned") ||
      errorObj?.error?.message?.includes("deprecated")) {
    const err = new Error(`Model ${modelId} is no longer available`);
    (err as any).code = "model_decommissioned";
    (err as any).modelId = modelId;
    throw err;
  }
  
  // Handle rate limiting
  if (response.status === 429) {
    const err = new Error("Rate limited");
    (err as any).rateLimited = true;
    throw err;
  }
  
  if (response.status === 413) {
    throw new Error("Message too long. Try starting a new conversation.");
  }
  throw new Error(`Groq error: ${response.status}`);
}

    if (!response.body) throw new Error("No response body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      if (abortSignal?.aborted) {
        reader.cancel();
        break;
      }
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      
      for (const line of lines) {
        const trimmedLine = line.trim();
        if (trimmedLine.startsWith("data: ") && trimmedLine !== "data: [DONE]") {
          try {
            const json = JSON.parse(trimmedLine.slice(6));
            const token = json.choices?.[0]?.delta?.content || "";
            if (token) onToken(token);
          } catch (e) {
            console.warn("[Stream] Failed to parse SSE line:", trimmedLine.slice(0, 100));
          }
        }
      }
    }
    
    if (buffer.trim().startsWith("data: ") && buffer.trim() !== "data: [DONE]") {
      try {
        const json = JSON.parse(buffer.trim().slice(6));
        const token = json.choices?.[0]?.delta?.content || "";
        if (token) onToken(token);
      } catch {}
    }
  };

  // Get available models for fallback
  const availableModels = cachedModels || FALLBACK_MODELS;
  const modelIds = availableModels.map(m => m.id);
  const triedModels = new Set<string>();

  // Try current model, with automatic fallback for errors
  // Start with 6 messages to reduce token usage and avoid rate limits
  let contextLimit = 6;
  let modelToTry = currentModel;
  
  while (contextLimit >= 2) {
    try {
      triedModels.add(modelToTry);
      await tryRequest(modelToTry, contextLimit);
      return; // Success, exit
    } catch (err: any) {
      // Handle context length exceeded - retry with fewer messages
      if (err.code === "context_length_exceeded" && contextLimit > 2) {
        onRoutingBanner("Message history too long, reducing context...");
        contextLimit = Math.floor(contextLimit / 2);
        continue;
      }
      
      // Handle decommissioned/unavailable model - try next available model
      if (err.code === "model_decommissioned" || err.rateLimited) {
        const reason = err.rateLimited 
          ? "Rate limit reached (tokens per minute)" 
          : `Model ${modelToTry} is no longer available`;
        
        // Show user-friendly message in routing banner
        if (err.rateLimited) {
          onRoutingBanner("Rate limit hit, switching models...");
        }
        
        // Find next available model that we haven't tried
        const nextModel = modelIds.find(id => !triedModels.has(id));
        
        if (nextModel && onModelSwitch) {
          console.log(`[Model Fallback] ${reason}, switching to ${nextModel}`);
          onModelSwitch(nextModel, reason + " — trying another model");
          modelToTry = nextModel;
          continue; // Retry with new model
        } else {
          throw new Error("Rate limit reached on all models. Please wait a moment and try again.");
        }
      }
      
      throw err;
    }
  }
}