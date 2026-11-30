// Image-provider proxies, ported near-verbatim from the old Express
// server/routes.ts. The client calls the same /api/image/* paths; only
// the plumbing changed (process.env -> Worker env, the runtime
// confirmed-paid set now lives in the Durable Object instead of a
// module-level Set that died on every restart).
//
// Preserved as-is, do not "fix":
// - Pollinations mislabels paid models as free: a model that 402s while
//   the account still has pollen gets moved to the Paid section.
// - A 403 is a per-prompt content filter, never a reason to touch the
//   model list.
// - HuggingFace is disabled by design (old API deprecated, new API paid):
//   the endpoints answer 503 / { available: false }.
// - Pollinations img2img was removed after live testing proved the API
//   ignores image_url — do not re-add it.

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

interface ImageEnv {
  POLLINATIONS_API_KEY?: string;
  AIRFORCE_API_KEY?: string;
}

type StoreFn = (path: string, method: string, body?: unknown) => Promise<Response>;

const POLLINATIONS_MODELS_CACHE_MS = 5 * 60 * 1000;
let pollinationsModelsCache: any[] | null = null;
let pollinationsModelsCachedAt = 0;

const FALLBACK_MODELS = [
  {
    id: "flux",
    name: "Flux Schnell",
    description: "Fast high-quality image generation",
    paidOnly: false,
    supportsImageInput: false,
    aliases: [],
    costPerImage: 0.0002,
  },
];

async function confirmedPaid(store: StoreFn): Promise<Set<string>> {
  const res = await store("/store/pollinations/confirmed-paid", "GET");
  const data = (await res.json()) as { models?: string[] };
  return new Set(data.models ?? []);
}

async function markConfirmedPaid(store: StoreFn, model: string): Promise<void> {
  await store("/store/pollinations/confirmed-paid", "POST", { model });
}

// GET /api/image/pollinations/models
export async function pollinationsModels(store: StoreFn): Promise<Response> {
  try {
    const now = Date.now();
    if (!pollinationsModelsCache || now - pollinationsModelsCachedAt > POLLINATIONS_MODELS_CACHE_MS) {
      const response = await fetch("https://gen.pollinations.ai/image/models");
      if (response.ok) {
        pollinationsModelsCache = await response.json();
        pollinationsModelsCachedAt = now;
      }
    }

    if (!pollinationsModelsCache || !Array.isArray(pollinationsModelsCache)) {
      return json({ models: FALLBACK_MODELS, usingFallback: true });
    }

    const paid = await confirmedPaid(store);
    const models = pollinationsModelsCache
      .filter((m: any) => Array.isArray(m.output_modalities) && m.output_modalities.includes("image"))
      .map((m: any) => ({
        id: m.name,
        name: m.description || m.name,
        description: m.description || m.name,
        // Mark as paid if Pollinations says so, OR if we discovered at runtime it requires payment
        paidOnly: m.paid_only === true || paid.has(m.name),
        supportsImageInput: Array.isArray(m.input_modalities) && m.input_modalities.includes("image"),
        aliases: m.aliases || [],
        costPerImage: m.pricing?.completionImageTokens != null ? parseFloat(String(m.pricing.completionImageTokens)) : null,
      }));

    return json({ models: models.length > 0 ? models : FALLBACK_MODELS, usingFallback: models.length === 0 });
  } catch (err) {
    console.error("[Pollinations] Models fetch error:", err);
    return json({ models: FALLBACK_MODELS, usingFallback: true });
  }
}

// GET /api/image/pollinations/balance — always fresh, no cache
export async function pollinationsBalance(env: ImageEnv): Promise<Response> {
  try {
    const apiKey = env.POLLINATIONS_API_KEY;
    if (!apiKey) return json({ error: "API key not configured" }, 503);
    const response = await fetch("https://gen.pollinations.ai/account/balance", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return json({ error: (err as any).error?.message || "Balance unavailable" }, response.status);
    }
    return json(await response.json());
  } catch (err) {
    console.error("[Pollinations] Balance fetch error:", err);
    return json({ error: "Failed to fetch balance" }, 500);
  }
}

// GET /api/image/pollinations/profile — always fresh
export async function pollinationsProfile(env: ImageEnv): Promise<Response> {
  try {
    const apiKey = env.POLLINATIONS_API_KEY;
    if (!apiKey) return json({ error: "API key not configured" }, 503);
    const response = await fetch("https://gen.pollinations.ai/account/profile", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      return json({ error: (err as any).error?.message || "Profile unavailable" }, response.status);
    }
    const data: any = await response.json();
    return json({ tier: data.tier, nextResetAt: data.nextResetAt });
  } catch (err) {
    console.error("[Pollinations] Profile fetch error:", err);
    return json({ error: "Failed to fetch profile" }, 500);
  }
}

// POST /api/image/pollinations
export async function pollinationsGenerate(env: ImageEnv, store: StoreFn, body: any): Promise<Response> {
  try {
    const { prompt, model = "flux", width = 1024, height = 1024, seed } = body ?? {};

    if (!prompt || typeof prompt !== "string") {
      return json({ error: "Prompt is required" }, 400);
    }

    const apiKey = env.POLLINATIONS_API_KEY;
    if (!apiKey) {
      return json(
        {
          error: "Pollinations API key not configured. Get a free key at enter.pollinations.ai",
          fallbackSuggestion: "Try using Puter.js instead, or configure a Pollinations API key.",
        },
        503,
      );
    }

    const encodedPrompt = encodeURIComponent(prompt);
    let url = `https://gen.pollinations.ai/image/${encodedPrompt}?width=${width}&height=${height}&nologo=true&model=${model}`;
    if (seed !== undefined) url += `&seed=${seed}`;

    console.log(`[Pollinations] Generating with model: ${model}`);

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(`[Pollinations] API error: ${response.status} for model ${model}`, errorText);

      if (response.status === 402) {
        // Check whether this model is supposed to be paidOnly per our cached model list.
        // If paidOnly=true → permanent restriction, move it to Paid.
        // If paidOnly=false → user's pollen balance is depleted (daily limit). Don't move it.
        const modelInfo = pollinationsModelsCache?.find((m: any) => m.name === model);
        const isPaidOnlyModel = modelInfo?.paid_only === true;

        if (isPaidOnlyModel) {
          await markConfirmedPaid(store, model);
          console.warn(`[Pollinations] Model ${model} confirmed paid — moved to Paid section in model list`);
          return json(
            {
              error: `Model "${model}" requires paid pollen credits.`,
              modelReclassified: true,
              fallbackModel: "flux",
            },
            402,
          );
        }

        // Model claims to be free but returned 402. Check the actual balance:
        // - Balance > 0: model secretly costs more than advertised (mislabeled) → move to Paid
        // - Balance ≈ 0: genuine daily limit reached → balance depleted message
        let currentBalance = 0;
        try {
          const balResp = await fetch("https://gen.pollinations.ai/account/balance", {
            headers: { Authorization: `Bearer ${apiKey}` },
          });
          if (balResp.ok) {
            const balData: any = await balResp.json();
            currentBalance = parseFloat(String(balData.balance ?? 0));
          }
        } catch {
          /* ignore — fall through to balance depleted */
        }

        if (currentBalance > 1e-10) {
          let realCostNote = "";
          try {
            const errBody = JSON.parse(errorText);
            const costMatch = errBody?.error?.message?.match(/costs?\s*~?([\d.]+)\s*pollen/i);
            if (costMatch) realCostNote = ` (actual cost: ~${costMatch[1]} pollen/image)`;
          } catch {
            /* ignore parse errors */
          }
          await markConfirmedPaid(store, model);
          console.warn(
            `[Pollinations] Model ${model} got 402 with balance ${currentBalance}${realCostNote} — mislabeled as free, moved to Paid section`,
          );
          return json(
            {
              error: `Model "${model}" requires paid pollen credits${realCostNote}.`,
              modelReclassified: true,
              fallbackModel: "flux",
            },
            402,
          );
        }

        console.warn(`[Pollinations] Model ${model} returned 402 — pollen balance depleted`);
        return json(
          {
            error: `Your pollen balance is depleted. Pollen refills 0.01/hour (max 0.24) — wait for the next hourly refill or switch to Puter.js for free generation.`,
            balanceDepleted: true,
          },
          402,
        );
      }

      if (response.status === 403) {
        // 403 = could be a content policy block (per-prompt) or a permission issue (per-key).
        // Content policy hits are NOT a reason to remove the model from the list.
        const isContentFilter =
          errorText.includes("content policy") ||
          errorText.includes("content_policy") ||
          errorText.includes("Forbidden") ||
          (errorText.includes("PAYMENT_REQUIRED") === false && errorText.includes("forbidden"));
        if (isContentFilter) {
          console.warn(`[Pollinations] Model ${model} content filter triggered (403) — prompt flagged, model NOT removed`);
          return json(
            {
              contentFiltered: true,
              error: `Your prompt was flagged by the content filter. Try rephrasing your description.`,
            },
            400,
          );
        }
        console.warn(`[Pollinations] Model ${model} returned 403 (permission/other) — not adding to paid-only filter`);
        return json(
          {
            error: `Model "${model}" returned a permission error. Try a different model or check your API key.`,
            fallbackSuggestion: "Try switching to Flux Schnell or another free model.",
          },
          403,
        );
      }

      if (response.status === 401) {
        return json(
          {
            error: "Pollinations API key is invalid or expired. Please update your key at enter.pollinations.ai",
            fallbackSuggestion: "Check your API key or try Puter.js instead.",
          },
          401,
        );
      }
      if (response.status === 429) {
        return json(
          {
            error: "Pollinations rate limit reached. Please wait a moment before trying again.",
            fallbackSuggestion: "Wait a moment and try again, or switch to Puter.js.",
          },
          429,
        );
      }

      return json(
        {
          error: `Pollinations API error: ${response.status}`,
          fallbackSuggestion: "Try again in a moment or switch to Puter.js.",
        },
        response.status,
      );
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("image")) {
      console.error(`[Pollinations] Unexpected content type: ${contentType}`);
      return json(
        {
          error: "Pollinations returned unexpected response (not an image)",
          fallbackSuggestion: "The model may not be available. Try a different model or switch to Puter.js.",
        },
        502,
      );
    }

    const imageBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(imageBuffer);
    let binary = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    const base64 = btoa(binary);
    const mimeType = contentType.includes("jpeg") ? "image/jpeg" : "image/png";
    const dataUrl = `data:${mimeType};base64,${base64}`;

    return json({ success: true, imageUrl: dataUrl, model });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[Pollinations] Internal server error (not a Pollinations failure):", message);
    return json(
      {
        error: `Internal error processing image response: ${message}`,
        internalError: true,
        fallbackSuggestion: "This is a server-side error, not a provider issue. Try again or switch to Puter.js.",
      },
      500,
    );
  }
}

// GET /api/image/airforce/models
export async function airforceModels(env: ImageEnv): Promise<Response> {
  const apiKey = env.AIRFORCE_API_KEY;
  if (!apiKey) {
    return json({ error: "API.Airforce key not configured. Sign up free at panel.api.airforce", needsApiKey: true }, 503);
  }

  try {
    const response = await fetch("https://api.airforce/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      return json({ error: `Could not fetch models: ${response.status}` }, response.status);
    }
    const data: any = await response.json();
    const models = (data.data || [])
      .filter((m: any) => m.supports_images && !m.id.includes("video"))
      .map((m: any) => ({
        id: m.id,
        isFree: m.pricepermilliontokens === 0,
        pricePerMillion: m.pricepermilliontokens,
        ownedBy: m.owned_by,
      }))
      .sort((a: any, b: any) => a.pricePerMillion - b.pricePerMillion);
    return json({ models });
  } catch (err) {
    console.error("[Airforce] Models fetch error:", err);
    return json({ error: "Failed to fetch models" }, 500);
  }
}

// POST /api/image/airforce
export async function airforceGenerate(env: ImageEnv, body: any): Promise<Response> {
  const { prompt, model = "dirtberry", width = 1024, height = 1024 } = body ?? {};

  if (!prompt || typeof prompt !== "string") {
    return json({ error: "Prompt is required" }, 400);
  }

  const apiKey = env.AIRFORCE_API_KEY;
  if (!apiKey) {
    return json(
      {
        error: "API.Airforce key not configured. Sign up free at panel.api.airforce",
        needsApiKey: true,
      },
      503,
    );
  }

  const size = `${width}x${height}`;
  console.log(`[Airforce] Generating with model: ${model}`);

  try {
    const response = await fetch("https://api.airforce/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, n: 1, size }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMsg = (errorData as any)?.error?.message || `Error ${response.status}`;

      if (response.status === 429) {
        console.warn(`[Airforce] Rate limit hit for model ${model}`);
        return json({ error: `Rate limit reached. ${errorMsg}`, rateLimited: true }, 429);
      }
      if (response.status === 401 || response.status === 403) {
        return json({ error: "API.Airforce key is invalid. Check your AIRFORCE_API_KEY secret.", invalidKey: true }, 401);
      }
      return json({ error: errorMsg }, response.status);
    }

    const data: any = await response.json();
    const item = data.data?.[0];

    if (!item) {
      return json({ error: "API.Airforce returned no image data" }, 502);
    }

    let imageUrl: string;

    if (item.b64_json) {
      imageUrl = `data:image/jpeg;base64,${item.b64_json}`;
    } else if (item.url) {
      const imgResp = await fetch(item.url);
      if (!imgResp.ok) {
        return json({ error: "Failed to retrieve image from API.Airforce CDN" }, 502);
      }
      const contentType = imgResp.headers.get("content-type") || "image/jpeg";
      const buf = await imgResp.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      const CHUNK = 0x8000;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
      }
      imageUrl = `data:${contentType};base64,${btoa(binary)}`;
    } else {
      return json({ error: "API.Airforce returned no image URL or data" }, 502);
    }

    return json({ success: true, imageUrl, model });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[Airforce] Internal error:", message);
    return json({ error: `Internal error: ${message}`, internalError: true }, 500);
  }
}

// GET /api/image/puter/models (proxied to avoid browser CORS)
export async function puterModels(): Promise<Response> {
  try {
    const response = await fetch("https://puter.com/puterai/image/models");
    if (!response.ok) {
      console.warn(`[Puter] Models API returned ${response.status}`);
      return json({ models: [] });
    }
    return json(await response.json());
  } catch (err) {
    console.warn("[Puter] Error fetching models:", err);
    return json({ models: [] });
  }
}

// POST /api/image/huggingface — disabled by design (see header)
export async function huggingfaceGenerate(): Promise<Response> {
  return json(
    {
      error: "Hugging Face image generation is temporarily unavailable. Their API has changed and now requires a paid subscription for most models.",
      fallbackSuggestion: "Try using Pollinations or Puter.js instead.",
    },
    503,
  );
}

// GET /api/image/huggingface/status — always unavailable, by design
export async function huggingfaceStatus(): Promise<Response> {
  return json({ available: false, models: [], reason: "API deprecated - requires paid tier" });
}
