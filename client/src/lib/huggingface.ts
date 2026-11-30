// src/lib/huggingface.ts
// Hugging Face image generation using Inference API with dynamic model discovery

import type { ProviderStatus } from "./pollinations";

export interface HuggingFaceModel {
  id: string;
  name: string;
  category: string;
}

export interface HuggingFaceModelCategory {
  name: string;
  models: HuggingFaceModel[];
}

export interface HuggingFaceImageResult {
  url: string;
  model: string;
  provider: string;
}

// Cache for dynamically discovered models
let cachedHFModels: HuggingFaceModel[] = [];
let hfModelsFetchPromise: Promise<HuggingFaceModel[]> | null = null;
// HuggingFace API is deprecated - set status to unavailable
let hfStatus: ProviderStatus = "unavailable";

export function getHuggingFaceStatus(): ProviderStatus {
  // HuggingFace old API is deprecated, always return unavailable
  return "unavailable";
}

// Categorize model based on its ID
function categorizeHFModel(id: string): string {
  const lower = id.toLowerCase();
  if (lower.includes("flux")) return "FLUX";
  if (lower.includes("sdxl") || lower.includes("stable-diffusion-xl")) return "Stable Diffusion XL";
  if (lower.includes("stable-diffusion-3")) return "Stable Diffusion 3";
  if (lower.includes("stable-diffusion")) return "Stable Diffusion";
  if (lower.includes("dreamshaper")) return "Artistic";
  if (lower.includes("realistic") || lower.includes("photon")) return "Realistic";
  if (lower.includes("playground")) return "Playground";
  if (lower.includes("animagine") || lower.includes("anime")) return "Anime";
  return "Other";
}

// Format model name for display
function formatHFModelName(id: string): string {
  // Extract the model name part after the org/
  const parts = id.split("/");
  const name = parts.length > 1 ? parts[1] : id;
  
  // Clean up common patterns
  return name
    .replace(/-/g, " ")
    .replace(/_/g, " ")
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Fetch available models from server (which discovers them from HF API)
export async function fetchHuggingFaceModels(): Promise<HuggingFaceModel[]> {
  if (cachedHFModels.length > 0) return cachedHFModels;
  if (hfModelsFetchPromise) return hfModelsFetchPromise;
  
  hfModelsFetchPromise = (async () => {
    try {
      const response = await fetch("/api/image/huggingface/status");
      if (!response.ok) {
        console.warn("[HuggingFace] Failed to fetch model status");
        hfStatus = "unavailable";
        cachedHFModels = [];
        return cachedHFModels;
      }
      
      const data = await response.json();
      
      if (!data.available || !data.models || data.models.length === 0) {
        console.log("[HuggingFace] No models available (may need API key)");
        hfStatus = "unavailable";
        cachedHFModels = [];
        return cachedHFModels;
      }
      
      // Convert model IDs to full model objects
      cachedHFModels = data.models.map((id: string) => ({
        id,
        name: formatHFModelName(id),
        category: categorizeHFModel(id),
      }));
      
      hfStatus = "available";
      console.log(`[HuggingFace] Loaded ${cachedHFModels.length} models from API`);
      return cachedHFModels;
    } catch (err) {
      console.warn("[HuggingFace] Error fetching models:", err);
      hfStatus = "unavailable";
      cachedHFModels = [];
      return cachedHFModels;
    }
  })();
  
  return hfModelsFetchPromise;
}

export function getHuggingFaceModels(): HuggingFaceModel[] {
  return cachedHFModels;
}

export function getHuggingFaceModelsByCategory(): HuggingFaceModelCategory[] {
  const categories = new Map<string, HuggingFaceModel[]>();
  
  for (const model of cachedHFModels) {
    const existing = categories.get(model.category) || [];
    existing.push(model);
    categories.set(model.category, existing);
  }
  
  return Array.from(categories.entries()).map(([name, models]) => ({
    name,
    models,
  }));
}

export function getDefaultHuggingFaceModel(): string {
  return "stabilityai/stable-diffusion-xl-base-1.0";
}

export function getSelectedHuggingFaceModel(): string {
  return localStorage.getItem("kyrosai_huggingface_model") || getDefaultHuggingFaceModel();
}

export function setSelectedHuggingFaceModel(model: string): void {
  localStorage.setItem("kyrosai_huggingface_model", model);
}

export interface HuggingFaceError extends Error {
  fallbackSuggestion?: string;
}

export async function generateHuggingFaceImage(
  prompt: string,
  modelId: string = getDefaultHuggingFaceModel()
): Promise<HuggingFaceImageResult> {
  console.log(`[HuggingFace] Generating with model: ${modelId} via server proxy`);
  
  // Call our server-side proxy instead of direct API
  const response = await fetch("/api/image/huggingface", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      model: modelId,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data.error || "Failed to generate image") as HuggingFaceError;
    error.fallbackSuggestion = data.fallbackSuggestion;
    throw error;
  }

  return {
    url: data.imageUrl,
    model: (data.model as string).split("/").pop() || data.model,
    provider: "Hugging Face",
  };
}

// Check availability - HuggingFace's old API (api-inference.huggingface.co) is deprecated
// The new router.huggingface.co requires their SDK and paid tier for most models
// Temporarily disabled until we implement the new SDK-based approach
export function isHuggingFaceAvailable(): boolean {
  // Temporarily disabled - API deprecated
  return false;
}

// Check server-side availability for more accurate status
export async function checkHuggingFaceStatus(): Promise<{ available: boolean; models: string[] }> {
  // Temporarily disabled - API deprecated
  return { available: false, models: [] };
}
