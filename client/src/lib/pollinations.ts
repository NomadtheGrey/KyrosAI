export type ImageProvider = "pollinations" | "puter" | "airforce";

const DEFAULT_POLLINATIONS_MODEL = "flux";

export type ProviderStatus = "available" | "issues" | "unavailable" | "loading" | "needs-api-key";

export interface PollinationsModel {
  id: string;
  name: string;
  description: string;
  paidOnly: boolean;
  supportsImageInput: boolean;
  aliases: string[];
  costPerImage: number | null;
}

export interface PollinationsOptions {
  width?: number;
  height?: number;
  seed?: number;
  model?: string;
}

export interface ImageGenerationResult {
  url: string;
  model: string;
  provider: string;
}

const FALLBACK_POLLINATIONS_MODELS: PollinationsModel[] = [
  {
    id: "flux",
    name: "Flux Schnell",
    description: "Flux Schnell - Fast high-quality image generation",
    paidOnly: false,
    supportsImageInput: false,
    aliases: [],
    costPerImage: 0.0002,
  },
];

let cachedPollinationsModels: PollinationsModel[] | null = null;
let pollinationsModelsFetchPromise: Promise<PollinationsModel[]> | null = null;
let pollinationsStatus: ProviderStatus = "loading";
let pollinationsUsingFallback = false;

export function getPollinationsStatus(): ProviderStatus {
  return pollinationsStatus;
}

export function isPollinationsUsingFallback(): boolean {
  return pollinationsUsingFallback;
}

export function invalidatePollinationsModelsCache(): void {
  cachedPollinationsModels = null;
  pollinationsModelsFetchPromise = null;
}

export async function fetchPollinationsModels(): Promise<PollinationsModel[]> {
  if (cachedPollinationsModels) return cachedPollinationsModels;
  if (pollinationsModelsFetchPromise) return pollinationsModelsFetchPromise;

  pollinationsModelsFetchPromise = (async () => {
    try {
      const response = await fetch("/api/image/pollinations/models");

      if (!response.ok) {
        console.warn("[Pollinations] Models endpoint returned error, using fallback");
        pollinationsStatus = "issues";
        pollinationsUsingFallback = true;
        cachedPollinationsModels = FALLBACK_POLLINATIONS_MODELS;
        return cachedPollinationsModels;
      }

      const data = await response.json();
      const modelList: any[] = data.models;

      let models: PollinationsModel[] = [];

      if (Array.isArray(modelList)) {
        models = modelList.map((m: any) => ({
          id: m.id ?? m.name,
          name: m.name ?? m.id,
          description: m.description ?? m.name ?? m.id,
          paidOnly: m.paidOnly === true,
          supportsImageInput: m.supportsImageInput === true,
          aliases: Array.isArray(m.aliases) ? m.aliases : [],
          costPerImage: m.costPerImage ?? null,
        }));
      }

      if (models.length === 0 || data.usingFallback) {
        pollinationsStatus = "issues";
        pollinationsUsingFallback = true;
        cachedPollinationsModels = models.length > 0 ? models : FALLBACK_POLLINATIONS_MODELS;
      } else {
        pollinationsStatus = "available";
        pollinationsUsingFallback = false;
        cachedPollinationsModels = models;
        console.log(`[Pollinations] Fetched ${cachedPollinationsModels.length} models`);
      }
      return cachedPollinationsModels;
    } catch (err) {
      console.warn("[Pollinations] Error fetching models, using fallback:", err);
      pollinationsStatus = "issues";
      pollinationsUsingFallback = true;
      cachedPollinationsModels = FALLBACK_POLLINATIONS_MODELS;
      return cachedPollinationsModels;
    }
  })();

  return pollinationsModelsFetchPromise;
}

export function getCachedPollinationsModels(): PollinationsModel[] {
  return cachedPollinationsModels || [];
}

export function getDefaultPollinationsModel(): string {
  return DEFAULT_POLLINATIONS_MODEL;
}

export function getSelectedPollinationsModel(): string {
  return localStorage.getItem("kyrosai_pollinations_model") || DEFAULT_POLLINATIONS_MODEL;
}

export function setSelectedPollinationsModel(model: string): void {
  localStorage.setItem("kyrosai_pollinations_model", model);
}

export async function generatePollinationsImage(
  prompt: string,
  options: PollinationsOptions = {}
): Promise<ImageGenerationResult> {
  const { width = 1024, height = 1024, seed, model = DEFAULT_POLLINATIONS_MODEL } = options;

  console.log(`[Pollinations] Generating with model: ${model}`);

  const response = await fetch("/api/image/pollinations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, model, width, height, seed }),
  });

  const data = await response.json();

  if (!response.ok) {
    if (data.contentFiltered) {
      // Content filter hit — per-prompt, not per-model. Don't switch model or invalidate cache.
      throw new Error(data.error || "Your prompt was flagged by the content filter. Try rephrasing your description.");
    }
    if (data.balanceDepleted) {
      // Pollen balance is empty — temporary, resets daily. Don't blacklist the model.
      throw new Error(data.error || "Your pollen balance is depleted. Try again after the daily reset or switch to Puter.js.");
    }
    if (data.modelReclassified) {
      // Model claimed to be free but confirmed paid — refresh model list so it moves to Paid section
      invalidatePollinationsModelsCache();
      setSelectedPollinationsModel(DEFAULT_POLLINATIONS_MODEL);
      throw new Error(
        `${data.error} It has been moved to the Paid section. Switched to Flux Schnell.`
      );
    }
    if (data.internalError) {
      // Our own server crashed processing the response — not a Pollinations failure
      throw new Error(`Something went wrong on our end: ${data.error}. The provider may have succeeded — try again.`);
    }
    if (response.status === 503 && data.error?.includes("API key not configured")) {
      pollinationsStatus = "needs-api-key";
      throw new Error(
        "Pollinations now requires an API key. Get a free one at enter.pollinations.ai and add it as POLLINATIONS_API_KEY in your app secrets."
      );
    }
    throw new Error(data.error || `Pollinations API error: ${response.status}`);
  }

  return {
    url: data.imageUrl,
    model: data.model || model,
    provider: "Pollinations",
  };
}

export function getImageProvider(): ImageProvider {
  const stored = localStorage.getItem("kyrosai_image_provider");
  if (stored === "pollinations" || stored === "puter" || stored === "airforce") {
    return stored;
  }
  return "pollinations";
}

export function setImageProvider(provider: ImageProvider): void {
  localStorage.setItem("kyrosai_image_provider", provider);
}
