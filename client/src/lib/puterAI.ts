// src/lib/puterAI.ts
// Puter.js AI utilities for dynamic model fetching
// Models now use provider:org/model format (e.g. "togetherai:black-forest-labs/flux.1-schnell")

import type { ProviderStatus } from "./pollinations";

export interface PuterImageModel {
  id: string;
  name: string;
  provider?: string;
  category: string;
}

export interface PuterImageModelCategory {
  name: string;
  models: PuterImageModel[];
}

let cachedImageModels: PuterImageModel[] | null = null;
let imageModelsFetchPromise: Promise<PuterImageModel[]> | null = null;
let puterStatus: ProviderStatus = "loading";

export function getPuterStatus(): ProviderStatus {
  return puterStatus;
}

export function getPuterImageModelsByCategory(): PuterImageModelCategory[] {
  const models = cachedImageModels || [];
  const categories = new Map<string, PuterImageModel[]>();
  
  for (const model of models) {
    const existing = categories.get(model.category) || [];
    existing.push(model);
    categories.set(model.category, existing);
  }
  
  return Array.from(categories.entries()).map(([name, models]) => ({
    name,
    models,
  }));
}

function formatModelDisplayName(fullId: string): string {
  const parts = fullId.split(":");
  const modelPath = parts.length > 1 ? parts[1] : fullId;
  const modelName = modelPath.includes("/") ? modelPath.split("/").pop()! : modelPath;
  return modelName
    .replace(/-/g, " ")
    .replace(/\./g, " ")
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function categorizeModel(id: string): string {
  const lowerId = id.toLowerCase();
  if (lowerId.includes("gpt-image") || lowerId.includes("dall-e")) return "OpenAI";
  if (lowerId.includes("flux")) return "FLUX";
  if (lowerId.includes("stable-diffusion") || lowerId.includes("sdxl")) return "Stable Diffusion";
  if (lowerId.includes("imagen") || lowerId.includes("gemini") || lowerId.includes("flash-image")) return "Google";
  if (lowerId.includes("grok")) return "xAI";
  if (lowerId.includes("seedream")) return "Seedream";
  if (lowerId.includes("hidream")) return "HiDream";
  if (lowerId.includes("ideogram")) return "Ideogram";
  if (lowerId.includes("dreamshaper") || lowerId.includes("juggernaut") || lowerId.includes("lucid") || lowerId.includes("phoenix")) return "Artistic";
  if (lowerId.includes("qwen")) return "Qwen";
  return "Other";
}

function getProviderPrefix(id: string): string {
  const colonIdx = id.indexOf(":");
  return colonIdx > 0 ? id.substring(0, colonIdx) : "";
}

export async function fetchPuterImageModels(): Promise<PuterImageModel[]> {
  if (cachedImageModels) return cachedImageModels;
  if (imageModelsFetchPromise) return imageModelsFetchPromise;

  imageModelsFetchPromise = (async () => {
    try {
      const response = await fetch("/api/image/puter/models");
      
      if (response.ok) {
        const data = await response.json();
        const modelList: string[] = data.models || [];
        
        if (modelList.length > 0) {
          cachedImageModels = modelList.map((fullId: string) => ({
            id: fullId,
            name: formatModelDisplayName(fullId),
            provider: getProviderPrefix(fullId),
            category: categorizeModel(fullId),
          }));
          
          puterStatus = "available";
          console.log(`[Puter] Loaded ${cachedImageModels.length} image models via server proxy`);
          return cachedImageModels;
        }
      }
      
      console.warn("[Puter] Server proxy returned no models");
      puterStatus = "unavailable";
      cachedImageModels = [];
      return cachedImageModels;
    } catch (err) {
      console.warn("[Puter] Error fetching image models:", err);
      puterStatus = "unavailable";
      cachedImageModels = [];
      return cachedImageModels;
    }
  })();

  return imageModelsFetchPromise;
}

export function getCachedImageModels(): PuterImageModel[] {
  return cachedImageModels || [];
}

export const DEFAULT_PUTER_IMAGE_MODEL = "togetherai:black-forest-labs/flux.1-schnell";

export function getSelectedPuterModel(): string {
  return localStorage.getItem("kyrosai_puter_image_model") || DEFAULT_PUTER_IMAGE_MODEL;
}

export function setSelectedPuterModel(model: string): void {
  localStorage.setItem("kyrosai_puter_image_model", model);
}

export function resetPuterSession(): void {
  try {
    if (typeof puter !== "undefined" && puter.auth) {
      puter.auth.signOut();
      console.log("[Puter] Session signed out");
    }
  } catch (err) {
    console.warn("[Puter] Error signing out:", err);
  }
  cachedImageModels = null;
  imageModelsFetchPromise = null;
  puterStatus = "loading";
  localStorage.removeItem("kyrosai_puter_image_model");
}
