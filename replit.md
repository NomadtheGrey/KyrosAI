# KyrosAI - Premium AI Chat Application

## Overview

KyrosAI is a premium, mobile-first AI chat web application built with React, Vite, and Tailwind CSS. It provides a ChatGPT-like conversational interface with multi-model AI routing, 12 color themes, project/conversation organization, and support for both text and image generation.

Text chat runs through Groq (streaming, auto model fallback on 429/decommissioned). Image generation runs through Pollinations, Puter.js, and API.Airforce. HuggingFace is disabled by design (old API deprecated, new API paid).

## Hosting — Cloudflare Workers + Durable Objects (since 2026-11-30)

The Replit/Express + Postgres server is gone. The app is a static client
(`vite build` → `dist/public`) served by a Worker (`worker/index.ts`),
which answers the same `/api/*` routes the client already calls:

- Auth, projects, conversations, messages, attachments live in one
  `KyrosAIStore` Durable Object (`worker/store-do.ts`). Login is
  username-only by design — no passwords; the client keeps the numeric
  user id in localStorage and sends it as the `x-user-id` header.
- Groq moved server-side (`worker/groq.ts`): the client used to call
  api.groq.com with `VITE_GROQ_API_KEY` in the bundle; it now calls
  `/api/groq/*` and the key is the `GROQ_API_KEY` Worker secret.
- Image providers are proxied from `worker/images.ts`, ported from the
  old server routes — including the Pollinations 402 reclassification
  (a model that claims free but 402s with balance left moves to Paid).
  That set now lives in the DO, so it survives deploys.
- `wrangler.toml`: `[assets]` `./dist/public` + SPA fallback, DO
  binding `KYROS_AI_STORE`.

## Secrets (Worker secrets — never in the repo)

- `GROQ_API_KEY` — required for chat (same Groq key as KyrosMindMap works).
- `POLLINATIONS_API_KEY` — required for Pollinations images (free at enter.pollinations.ai).
- `AIRFORCE_API_KEY` — optional (free at panel.api.airforce).
- Puter.js needs no key. Without keys the UI shows its needs-api-key states.

## Notes

- Replit chats did not carry over: the Replit export had no database
  dump, so the Workers app starts fresh.
- `USE_REAL_API = false` in `client/src/lib/config.ts` is stale — the
  mock (`mockAI.ts`) is dead code; `ChatArea` calls the real Groq path.
- Pollinations img2img was removed after live testing proved the API
  ignores `image_url` — do not re-add it.
- `attached_assets/` holds debug pastes/screenshots from Replit, no secrets.

## User Preferences

Preferred communication style: Simple, everyday language.
