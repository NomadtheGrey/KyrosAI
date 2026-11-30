import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertUserSchema, insertProjectSchema, insertConversationSchema, insertMessageSchema, insertProjectAttachmentSchema } from "@shared/schema";
import { z } from "zod";


export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // AUTH ROUTES
  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username } = req.body;
      if (!username || typeof username !== "string") {
        return res.status(400).json({ error: "Username is required" });
      }
      
      let user = await storage.getUserByUsername(username);
      if (!user) {
        user = await storage.createUser({ 
          username, 
          theme: "midnight-black",
          createdAt: Math.floor(Date.now() / 1000)
        });
        
        // Create default project for new users
        const project = await storage.createProject({
          userId: user.id,
          name: "My First Project",
          createdAt: Math.floor(Date.now() / 1000)
        });
        
        return res.json({ user, defaultProject: project });
      }
      
      res.json({ user });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  app.get("/api/auth/me", async (req, res) => {
    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    const user = await storage.getUser(Number(userId));
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    
    res.json({ user });
  });

  app.patch("/api/auth/theme", async (req, res) => {
    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    const { theme } = req.body;
    const user = await storage.updateUserTheme(Number(userId), theme);
    res.json({ user });
  });

  // PROJECT ROUTES
  app.get("/api/projects", async (req, res) => {
    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    const projects = await storage.getProjectsByUser(Number(userId));
    res.json({ projects });
  });

  app.post("/api/projects", async (req, res) => {
    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    const { name } = req.body;
    const project = await storage.createProject({
      userId: Number(userId),
      name,
      createdAt: Math.floor(Date.now() / 1000)
    });
    
    res.json({ project });
  });

  app.delete("/api/projects/:id", async (req, res) => {
    const userId = req.headers["x-user-id"];
    if (!userId) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    
    await storage.deleteProject(Number(req.params.id));
    res.json({ success: true });
  });

  // PROJECT ATTACHMENTS ROUTES
  app.get("/api/projects/:projectId/attachments", async (req, res) => {
    try {
      const attachments = await storage.getProjectAttachments(Number(req.params.projectId));
      res.json({ attachments });
    } catch (error) {
      console.error("Error fetching attachments:", error);
      res.status(500).json({ error: "Failed to fetch attachments" });
    }
  });

  app.post("/api/projects/:projectId/attachments", async (req, res) => {
    try {
      const projectId = Number(req.params.projectId);
      
      // Validate request body with Zod schema
      const attachmentInput = insertProjectAttachmentSchema.omit({ projectId: true, createdAt: true }).parse(req.body);
      
      const attachment = await storage.createProjectAttachment({
        projectId,
        name: attachmentInput.name,
        type: attachmentInput.type,
        content: attachmentInput.content,
        createdAt: Math.floor(Date.now() / 1000)
      });
      
      res.json({ attachment });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid attachment data", details: error.errors });
      }
      console.error("Error creating attachment:", error);
      res.status(500).json({ error: "Failed to create attachment" });
    }
  });

  app.delete("/api/attachments/:id", async (req, res) => {
    try {
      await storage.deleteProjectAttachment(Number(req.params.id));
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting attachment:", error);
      res.status(500).json({ error: "Failed to delete attachment" });
    }
  });

  // CONVERSATION ROUTES
  app.get("/api/projects/:projectId/conversations", async (req, res) => {
    const conversations = await storage.getConversationsByProject(Number(req.params.projectId));
    res.json({ conversations });
  });

  app.post("/api/conversations", async (req, res) => {
    const { projectId, title } = req.body;
    const now = Math.floor(Date.now() / 1000);
    
    const conversation = await storage.createConversation({
      projectId: Number(projectId),
      title: title || "New Chat",
      createdAt: now,
      updatedAt: now
    });
    
    res.json({ conversation });
  });

  app.patch("/api/conversations/:id", async (req, res) => {
    const { title } = req.body;
    const conversation = await storage.updateConversation(Number(req.params.id), {
      title,
      updatedAt: Math.floor(Date.now() / 1000)
    });
    
    res.json({ conversation });
  });

  app.delete("/api/conversations/:id", async (req, res) => {
    await storage.deleteConversation(Number(req.params.id));
    res.json({ success: true });
  });

  // MESSAGE ROUTES
  app.get("/api/conversations/:conversationId/messages", async (req, res) => {
    const messages = await storage.getMessagesByConversation(Number(req.params.conversationId));
    res.json({ messages });
  });

  app.post("/api/messages", async (req, res) => {
    const { conversationId, role, content, routingBanner, isImage, imagePrompt, imageUrl, imageModel, imageProvider, fileName, fileType } = req.body;
    
    const message = await storage.createMessage({
      conversationId: Number(conversationId),
      role,
      content,
      timestamp: Math.floor(Date.now() / 1000),
      routingBanner: routingBanner || null,
      isImage: isImage || false,
      imagePrompt: imagePrompt || null,
      imageUrl: imageUrl || null,
      imageModel: imageModel || null,
      imageProvider: imageProvider || null,
      fileName: fileName || null,
      fileType: fileType || null
    });
    
    // Also update conversation's updatedAt
    await storage.updateConversation(Number(conversationId), {
      updatedAt: Math.floor(Date.now() / 1000)
    });
    
    res.json({ message });
  });

  app.patch("/api/messages/:id", async (req, res) => {
    const { content } = req.body;
    const message = await storage.updateMessage(Number(req.params.id), content);
    res.json({ message });
  });

  // POLLINATIONS — runtime confirmed-paid set: models that claimed to be free but returned 402
  // These are moved to the Paid section of the model list rather than hidden entirely
  const pollinationsConfirmedPaid = new Set<string>();

  // POLLINATIONS MODELS LIST (proxied to avoid CORS, corrected endpoint)
  // Correct endpoint: /image/models (not /models/image which 404s)
  let pollinationsModelsCache: any[] | null = null;
  let pollinationsModelsCachedAt = 0;
  const POLLINATIONS_MODELS_CACHE_MS = 5 * 60 * 1000;

  app.get("/api/image/pollinations/models", async (_req, res) => {
    try {
      const now = Date.now();
      if (!pollinationsModelsCache || now - pollinationsModelsCachedAt > POLLINATIONS_MODELS_CACHE_MS) {
        const response = await fetch("https://gen.pollinations.ai/image/models");
        if (response.ok) {
          pollinationsModelsCache = await response.json();
          pollinationsModelsCachedAt = now;
        }
      }

      const fallback = [
        { id: "flux", name: "Flux Schnell", description: "Fast high-quality image generation", paidOnly: false, supportsImageInput: false, aliases: [], costPerImage: 0.0002 }
      ];

      if (!pollinationsModelsCache || !Array.isArray(pollinationsModelsCache)) {
        return res.json({ models: fallback, usingFallback: true });
      }

      const models = pollinationsModelsCache
        .filter((m: any) => Array.isArray(m.output_modalities) && m.output_modalities.includes("image"))
        .map((m: any) => ({
          id: m.name,
          name: m.description || m.name,
          description: m.description || m.name,
          // Mark as paid if Pollinations says so, OR if we discovered at runtime it requires payment
          paidOnly: m.paid_only === true || pollinationsConfirmedPaid.has(m.name),
          supportsImageInput: Array.isArray(m.input_modalities) && m.input_modalities.includes("image"),
          aliases: m.aliases || [],
          costPerImage: m.pricing?.completionImageTokens != null ? parseFloat(String(m.pricing.completionImageTokens)) : null,
        }));

      res.json({ models: models.length > 0 ? models : fallback, usingFallback: models.length === 0 });
    } catch (err) {
      console.error("[Pollinations] Models fetch error:", err);
      res.json({
        models: [{ id: "flux", name: "Flux Schnell", description: "Fast high-quality image generation", paidOnly: false, supportsImageInput: false, aliases: [], costPerImage: 0.0002 }],
        usingFallback: true
      });
    }
  });

  // POLLINATIONS BALANCE — always fetches fresh from Pollinations (no cache)
  // Balance only changes on two events: image generation (client triggers refresh) or daily reset (client schedules refresh)
  app.get("/api/image/pollinations/balance", async (_req, res) => {
    try {
      const apiKey = process.env.POLLINATIONS_API_KEY;
      if (!apiKey) return res.status(503).json({ error: "API key not configured" });
      const response = await fetch("https://gen.pollinations.ai/account/balance", {
        headers: { "Authorization": `Bearer ${apiKey}` }
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return res.status(response.status).json({ error: (err as any).error?.message || "Balance unavailable" });
      }
      res.json(await response.json());
    } catch (err) {
      console.error("[Pollinations] Balance fetch error:", err);
      res.status(500).json({ error: "Failed to fetch balance" });
    }
  });

  // POLLINATIONS PROFILE — always fetches fresh (tier and nextResetAt rarely change, but no guessing)
  app.get("/api/image/pollinations/profile", async (_req, res) => {
    try {
      const apiKey = process.env.POLLINATIONS_API_KEY;
      if (!apiKey) return res.status(503).json({ error: "API key not configured" });
      const response = await fetch("https://gen.pollinations.ai/account/profile", {
        headers: { "Authorization": `Bearer ${apiKey}` }
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        return res.status(response.status).json({ error: (err as any).error?.message || "Profile unavailable" });
      }
      const data: any = await response.json();
      res.json({ tier: data.tier, nextResetAt: data.nextResetAt });
    } catch (err) {
      console.error("[Pollinations] Profile fetch error:", err);
      res.status(500).json({ error: "Failed to fetch profile" });
    }
  });

  // POLLINATIONS IMAGE GENERATION PROXY
  // Uses gen.pollinations.ai with Authorization header (sk_ key)
  app.post("/api/image/pollinations", async (req, res) => {
    try {
      const { prompt, model = "flux", width = 1024, height = 1024, seed } = req.body;
      
      if (!prompt || typeof prompt !== "string") {
        return res.status(400).json({ error: "Prompt is required" });
      }
      
      const apiKey = process.env.POLLINATIONS_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: "Pollinations API key not configured. Get a free key at enter.pollinations.ai",
          fallbackSuggestion: "Try using Puter.js instead, or configure a Pollinations API key."
        });
      }
      
      const encodedPrompt = encodeURIComponent(prompt);
      let url = `https://gen.pollinations.ai/image/${encodedPrompt}?width=${width}&height=${height}&nologo=true&model=${model}`;
      if (seed !== undefined) url += `&seed=${seed}`;

      console.log(`[Pollinations] Generating with model: ${model}`);
      
      const response = await fetch(url, {
        headers: { "Authorization": `Bearer ${apiKey}` }
      });
      
      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        console.error(`[Pollinations] API error: ${response.status} for model ${model}`, errorText);

        if (response.status === 402) {
          // Check whether this model is supposed to be paidOnly per our cached model list.
          // If paidOnly=true → permanent restriction, blacklist it.
          // If paidOnly=false → user's pollen balance is depleted (daily limit). Don't blacklist.
          // Raw Pollinations API uses m.name (not m.id) and m.paid_only (snake_case)
          const modelInfo = pollinationsModelsCache?.find((m: any) => m.name === model);
          const isPaidOnlyModel = modelInfo?.paid_only === true;

          if (isPaidOnlyModel) {
            // Definitively paid model → move to Paid section
            pollinationsConfirmedPaid.add(model);
            console.warn(`[Pollinations] Model ${model} confirmed paid — moved to Paid section in model list`);
            return res.status(402).json({
              error: `Model "${model}" requires paid pollen credits.`,
              modelReclassified: true,
              fallbackModel: "flux"
            });
          } else {
            // Model claims to be free but returned 402. Check the actual balance:
            // - Balance > 0: model secretly costs more than advertised (mislabeled by Pollinations) → move to Paid section
            // - Balance ≈ 0: genuine daily limit reached → balance depleted message
            let currentBalance = 0;
            try {
              const apiKey = process.env.POLLINATIONS_API_KEY;
              const balResp = await fetch("https://gen.pollinations.ai/account/balance", {
                headers: { "Authorization": `Bearer ${apiKey}` }
              });
              if (balResp.ok) {
                const balData: any = await balResp.json();
                currentBalance = parseFloat(String(balData.balance ?? 0));
              }
            } catch { /* ignore — fall through to balance depleted */ }

            if (currentBalance > 1e-10) {
              // Has pollen but still got 402 — model is actually paid regardless of its label
              // Pollinations sometimes tells us the real cost in the error body — extract it
              let realCostNote = "";
              try {
                const errBody = JSON.parse(errorText);
                const costMatch = errBody?.error?.message?.match(/costs?\s*~?([\d.]+)\s*pollen/i);
                if (costMatch) realCostNote = ` (actual cost: ~${costMatch[1]} pollen/image)`;
              } catch { /* ignore parse errors */ }
              pollinationsConfirmedPaid.add(model);
              console.warn(`[Pollinations] Model ${model} got 402 with balance ${currentBalance}${realCostNote} — mislabeled as free, moved to Paid section`);
              return res.status(402).json({
                error: `Model "${model}" requires paid pollen credits${realCostNote}.`,
                modelReclassified: true,
                fallbackModel: "flux"
              });
            } else {
              console.warn(`[Pollinations] Model ${model} returned 402 — pollen balance depleted`);
              return res.status(402).json({
                error: `Your pollen balance is depleted. Pollen refills 0.01/hour (max 0.24) — wait for the next hourly refill or switch to Puter.js for free generation.`,
                balanceDepleted: true
              });
            }
          }
        }

        if (response.status === 403) {
          // 403 = could be a content policy block (per-prompt) or a permission issue (per-key)
          // Content policy hits are NOT a reason to remove the model from the list —
          // they depend on the prompt, not the model. Do NOT add to runtime filter.
          const isContentFilter = errorText.includes("content policy") ||
            errorText.includes("content_policy") ||
            errorText.includes("Forbidden") ||
            errorText.includes("PAYMENT_REQUIRED") === false && errorText.includes("forbidden");
          if (isContentFilter) {
            console.warn(`[Pollinations] Model ${model} content filter triggered (403) — prompt flagged, model NOT removed`);
            return res.status(400).json({
              contentFiltered: true,
              error: `Your prompt was flagged by the content filter. Try rephrasing your description.`
            });
          }
          // Generic 403 that isn't a content filter — still don't remove the model permanently
          console.warn(`[Pollinations] Model ${model} returned 403 (permission/other) — not adding to paid-only filter`);
          return res.status(403).json({
            error: `Model "${model}" returned a permission error. Try a different model or check your API key.`,
            fallbackSuggestion: "Try switching to Flux Schnell or another free model."
          });
        }

        if (response.status === 401) {
          return res.status(401).json({
            error: "Pollinations API key is invalid or expired. Please update your key at enter.pollinations.ai",
            fallbackSuggestion: "Check your API key or try Puter.js instead."
          });
        }
        if (response.status === 429) {
          return res.status(429).json({
            error: "Pollinations rate limit reached. Please wait a moment before trying again.",
            fallbackSuggestion: "Wait a moment and try again, or switch to Puter.js."
          });
        }
        
        return res.status(response.status).json({
          error: `Pollinations API error: ${response.status}`,
          fallbackSuggestion: "Try again in a moment or switch to Puter.js."
        });
      }
      
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("image")) {
        console.error(`[Pollinations] Unexpected content type: ${contentType}`);
        return res.status(502).json({
          error: "Pollinations returned unexpected response (not an image)",
          fallbackSuggestion: "The model may not be available. Try a different model or switch to Puter.js."
        });
      }
      
      const imageBuffer = await response.arrayBuffer();
      const base64 = Buffer.from(imageBuffer).toString("base64");
      const mimeType = contentType.includes("jpeg") ? "image/jpeg" : "image/png";
      const dataUrl = `data:${mimeType};base64,${base64}`;

      res.json({
        success: true,
        imageUrl: dataUrl,
        model: model
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[Pollinations] Internal server error (not a Pollinations failure):", message);
      res.status(500).json({
        error: `Internal error processing image response: ${message}`,
        internalError: true,
        fallbackSuggestion: "This is a server-side error, not a provider issue. Try again or switch to Puter.js."
      });
    }
  });

  // API.AIRFORCE — MODELS LIST
  app.get("/api/image/airforce/models", async (_req, res) => {
    const apiKey = process.env.AIRFORCE_API_KEY;
    if (!apiKey) return res.status(503).json({ error: "API.Airforce key not configured. Sign up free at panel.api.airforce", needsApiKey: true });

    try {
      const response = await fetch("https://api.airforce/v1/models", {
        headers: { "Authorization": `Bearer ${apiKey}` }
      });
      if (!response.ok) {
        return res.status(response.status).json({ error: `Could not fetch models: ${response.status}` });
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
      res.json({ models });
    } catch (err) {
      console.error("[Airforce] Models fetch error:", err);
      res.status(500).json({ error: "Failed to fetch models" });
    }
  });

  // API.AIRFORCE — IMAGE GENERATION PROXY
  app.post("/api/image/airforce", async (req, res) => {
    const { prompt, model = "dirtberry", width = 1024, height = 1024 } = req.body;

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "Prompt is required" });
    }

    const apiKey = process.env.AIRFORCE_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: "API.Airforce key not configured. Sign up free at panel.api.airforce",
        needsApiKey: true
      });
    }

    const size = `${width}x${height}`;
    console.log(`[Airforce] Generating with model: ${model}`);

    try {
      const response = await fetch("https://api.airforce/v1/images/generations", {
        method: "POST",
        headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, prompt, n: 1, size })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMsg = (errorData as any)?.error?.message || `Error ${response.status}`;

        if (response.status === 429) {
          console.warn(`[Airforce] Rate limit hit for model ${model}`);
          return res.status(429).json({ error: `Rate limit reached. ${errorMsg}`, rateLimited: true });
        }
        if (response.status === 401 || response.status === 403) {
          return res.status(401).json({ error: "API.Airforce key is invalid. Check your AIRFORCE_API_KEY secret.", invalidKey: true });
        }
        return res.status(response.status).json({ error: errorMsg });
      }

      const data: any = await response.json();
      const item = data.data?.[0];

      if (!item) {
        return res.status(502).json({ error: "API.Airforce returned no image data" });
      }

      let imageUrl: string;

      if (item.b64_json) {
        imageUrl = `data:image/jpeg;base64,${item.b64_json}`;
      } else if (item.url) {
        const imgResp = await fetch(item.url);
        if (!imgResp.ok) {
          return res.status(502).json({ error: "Failed to retrieve image from API.Airforce CDN" });
        }
        const contentType = imgResp.headers.get("content-type") || "image/jpeg";
        const buf = await imgResp.arrayBuffer();
        imageUrl = `data:${contentType};base64,${Buffer.from(buf).toString("base64")}`;
      } else {
        return res.status(502).json({ error: "API.Airforce returned no image URL or data" });
      }

      res.json({ success: true, imageUrl, model });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[Airforce] Internal error:", message);
      res.status(500).json({ error: `Internal error: ${message}`, internalError: true });
    }
  });

  // PUTER.JS MODELS LIST (proxied to avoid browser CORS)
  app.get("/api/image/puter/models", async (_req, res) => {
    try {
      const response = await fetch("https://puter.com/puterai/image/models");
      if (!response.ok) {
        console.warn(`[Puter] Models API returned ${response.status}`);
        return res.json({ models: [] });
      }
      const data = await response.json();
      res.json(data);
    } catch (err) {
      console.warn("[Puter] Error fetching models:", err);
      res.json({ models: [] });
    }
  });

  // HUGGING FACE IMAGE GENERATION PROXY
  // Currently disabled - HuggingFace's old API is deprecated, new API requires paid tier
  app.post("/api/image/huggingface", async (_req, res) => {
    return res.status(503).json({
      error: "Hugging Face image generation is temporarily unavailable. Their API has changed and now requires a paid subscription for most models.",
      fallbackSuggestion: "Try using Pollinations or Puter.js instead."
    });
  });

  // HuggingFace status - always return unavailable
  app.get("/api/image/huggingface/status", async (_req, res) => {
    return res.json({ available: false, models: [], reason: "API deprecated - requires paid tier" });
  });

  return httpServer;
}
