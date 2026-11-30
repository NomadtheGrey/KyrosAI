export interface AirforceModel {
  id: string;
  isFree: boolean;
  pricePerMillion: number;
  ownedBy: string;
}

export interface AirforceModelCategory {
  name: string;
  models: AirforceModel[];
}

let cachedAirforceModels: AirforceModel[] | null = null;
let aiforceModelsFetchPromise: Promise<AirforceModel[]> | null = null;
let airforceStatus: "available" | "unavailable" | "loading" | "needs-api-key" = "loading";

export function getAirforceStatus(): typeof airforceStatus {
  return airforceStatus;
}

export function getSelectedAirforceModel(): string {
  return localStorage.getItem("kyrosai_airforce_model") || "dirtberry";
}

export function setSelectedAirforceModel(model: string): void {
  localStorage.setItem("kyrosai_airforce_model", model);
}

export function getCachedAirforceModels(): AirforceModel[] {
  return cachedAirforceModels || [];
}

export function getAirforceModelsByCategory(): AirforceModelCategory[] {
  const models = cachedAirforceModels || [];
  const free = models.filter(m => m.isFree);
  const paid = models.filter(m => !m.isFree);
  const result: AirforceModelCategory[] = [];
  if (free.length > 0) result.push({ name: "Free", models: free });
  if (paid.length > 0) result.push({ name: "Credits", models: paid });
  return result;
}

export async function fetchAirforceModels(): Promise<AirforceModel[]> {
  if (cachedAirforceModels) return cachedAirforceModels;
  if (aiforceModelsFetchPromise) return aiforceModelsFetchPromise;

  aiforceModelsFetchPromise = (async () => {
    try {
      const response = await fetch("/api/image/airforce/models");
      const data = await response.json();

      if (!response.ok || data.needsApiKey) {
        airforceStatus = response.status === 503 ? "needs-api-key" : "unavailable";
        cachedAirforceModels = [];
        return [];
      }

      const models: AirforceModel[] = (data.models || []);
      cachedAirforceModels = models;
      airforceStatus = models.length > 0 ? "available" : "unavailable";
      console.log(`[Airforce] Fetched ${models.length} image models`);
      return models;
    } catch (err) {
      console.warn("[Airforce] Error fetching models:", err);
      airforceStatus = "unavailable";
      cachedAirforceModels = [];
      return [];
    }
  })();

  return aiforceModelsFetchPromise;
}

export async function generateAirforceImage(
  prompt: string,
  model = "dirtberry",
  width = 1024,
  height = 1024
): Promise<{ url: string; model: string; provider: string }> {
  const response = await fetch("/api/image/airforce", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, model, width, height }),
  });

  const data = await response.json();

  if (!response.ok) {
    if (data.rateLimited) {
      throw new Error("Rate limit reached — free models allow 1 request per minute. Wait a moment and try again.");
    }
    if (data.invalidKey) {
      throw new Error("API.Airforce key is invalid. Check your AIRFORCE_API_KEY secret.");
    }
    if (data.needsApiKey) {
      throw new Error("API.Airforce is not configured. Add an AIRFORCE_API_KEY to your app secrets.");
    }
    if (data.internalError) {
      throw new Error(`Something went wrong on our end: ${data.error}. Try again.`);
    }
    throw new Error(data.error || `API.Airforce error: ${response.status}`);
  }

  return {
    url: data.imageUrl,
    model: data.model || model,
    provider: "API.Airforce",
  };
}
