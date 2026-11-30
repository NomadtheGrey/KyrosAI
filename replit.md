# KyrosAI - Premium AI Chat Application

## Overview

KyrosAI is a premium, mobile-first AI chat web application built with React, Vite, and Tailwind CSS. The application provides a ChatGPT-like conversational interface with multi-model AI routing, beautiful theming system with 12 color schemes, project/conversation organization, and support for both text and image generation.

The app currently supports real Groq API integration for text generation and Puter.js for image generation, with a fallback mock mode for development without API keys.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript, bundled via Vite
- **Styling**: Tailwind CSS with mobile-first responsive design
- **Component Library**: shadcn/ui components built on Radix UI primitives
- **State Management**: React Context API with useReducer pattern (`AppContext.tsx`)
- **Data Persistence**: PostgreSQL database via REST API (user ID stored in localStorage)
- **Data Fetching**: Custom API client (`client/src/lib/api.ts`) for all CRUD operations

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript compiled with tsx
- **Database**: PostgreSQL via Drizzle ORM with full CRUD implementation (`server/storage.ts`)
- **API**: RESTful endpoints for auth, projects, conversations, and messages
- **Build**: Custom esbuild script for production bundling with allowlisted dependencies

### Key Design Patterns
1. **Provider Pattern**: AppContext wraps the entire application, managing global state for user, projects, conversations, messages, and theme
2. **Feature-based Organization**: Components organized by feature (ChatArea, ChatSidebar, ChatMessage, etc.)
3. **Path Aliases**: `@/` maps to client/src, `@shared/` maps to shared directory
4. **Mobile-First Design**: All components built with touch-friendly targets and responsive breakpoints

### AI Integration Architecture
- **Text Generation**: Groq API with dynamic model fetching and selection
- **Image Generation**: Multi-provider system with dynamic model discovery:
  - **Pollinations.ai** - Uses new gen.pollinations.ai endpoint, requires API key (free tier at enter.pollinations.ai), server-side proxy at POST /api/image/pollinations
  - **Puter.js** (free) - Models use provider:org/model format (e.g. "togetherai:black-forest-labs/flux.1-schnell"), fetched from https://puter.com/puterai/image/models
  - **Hugging Face** - Temporarily disabled (API deprecated, now requires paid SDK)
- **Provider Status System**: Real-time status indicators (loading, limited, unavailable, needs-api-key)
- **Provider Session Reset**: Puter.js supports session reset (signOut + re-auth) to handle exhausted accounts
- **Pollinations Model Discovery**: Fetches from correct `https://gen.pollinations.ai/image/models` endpoint. Models enriched with `paidOnly`, `supportsImageInput`, `costPerImage` fields. Video-only models filtered out. Fallback is flux only.
- **Pollinations Runtime Reclassification**: Server-side Set tracks models that require payment at runtime. When a model returns 402, the server checks the actual account balance to determine the true cause: if balance > 0 the model is mislabeled as free and gets moved to the Paid section; if balance ≈ 0 it's a genuine daily limit depletion. This correctly handles models like `gptimage` which Pollinations labels as free but actually charges OpenAI-tier costs. Reclassified models move from the "Free" to "Paid" group in the dropdown so users understand why. 403 content-filter responses are per-prompt, not per-model — no reclassification occurs. No TTL needed; the Set resets on server restart.
- **Pollinations Account Status**: Server proxies `GET /account/balance` and `GET /account/profile` via sk_ key. UI shows images remaining (calculated as `floor(balance / costPerImage)`), tier, and time until next hourly refill.
- **Pollinations Pollen Refill Model (as of March 2026)**: Spore tier refills 0.01 pollen/hour (max accumulation: 0.24 pollen). This is NOT a daily reset — it's an hourly top-up. At 0.001/image for Flux Schnell: 10 new images per hour capacity, 240 max. UI shows "Refills in Xm" (not "Resets").
- **Fallback Resilience**: Pollinations fallback is flux only (the single reliably free model)
- **Image-to-Image**: Removed. Live testing confirmed the Pollinations API ignores the `image_url` parameter entirely — klein returns a fresh text-to-image generation regardless of source image provided. The EXIF tracking data in the returned image explicitly showed `"image":[]` (empty), confirming the parameter is accepted but not acted upon. All img2img UI, model filtering, temp image store, and server-side temp endpoint have been removed.
- **Vision/Image Analysis**: Groq vision models (Llama 3.2 Vision, Llama 4 Scout) can analyze uploaded images and generated images
- **Error Handling**: User-friendly error messages with actionable suggestions (e.g., switch provider, try again)
- **Streaming**: Real-time token streaming for chat responses

### Vision Capabilities
- Upload images via file upload button (accepts image/*)
- Images converted to base64 data URLs for API
- Auto-switches to vision model when image attached
- Can analyze Pollinations-generated images in follow-up messages
- Vision models: llama-3.2-90b-vision-preview, llama-3.2-11b-vision-preview, meta-llama/llama-4-scout

### Theme System
- 12 predefined color themes stored in CSS custom properties
- Theme selection persisted in localStorage and applied via class on root element
- Themes defined in both `shared/schema.ts` and `client/src/index.css`

## External Dependencies

### APIs & Services
- **Groq API**: Primary LLM provider for text generation (requires `VITE_GROQ_API_KEY`)
- **Pollinations.ai**: Image generation via gen.pollinations.ai (requires `POLLINATIONS_API_KEY` - free tier available)
- **Puter.js**: Browser-based AI SDK for image generation (loaded via CDN script, client-side auth)
- **API.Airforce**: Direct image generation API (requires `AIRFORCE_API_KEY` — free key at panel.api.airforce). OpenAI-compatible REST format. Free models: `dirtberry`, `special-berry`. Rate limit: 1 req/min on free models.
- **Hugging Face**: Removed from UI (API deprecated, requires paid tier). Server-side stub returns 503.
- **Google Fonts**: Inter font family for typography

### Database
- **PostgreSQL**: Fully integrated via Drizzle ORM with `DATABASE_URL` environment variable
- **Drizzle Kit**: Database migrations via `npm run db:push`
- **Tables**: users, projects, conversations, messages with proper foreign key relations
- **Storage Class**: `DatabaseStorage` in `server/storage.ts` implements all CRUD operations

### Key NPM Packages
- **UI**: Radix UI primitives, shadcn/ui components, Lucide icons
- **Forms**: React Hook Form with Zod validation
- **Utilities**: date-fns, clsx, tailwind-merge, class-variance-authority
- **Backend**: Express, express-session, connect-pg-simple for session storage

### Environment Variables Required
- `DATABASE_URL`: PostgreSQL connection string
- `VITE_GROQ_API_KEY`: Groq API key for text generation
- `POLLINATIONS_API_KEY`: (Required for Pollinations) Free API key from enter.pollinations.ai (server-side secret)
- `VITE_GEMINI_API_KEY`: (Optional) Google Gemini API key
- `VITE_OPENAI_API_KEY`: (Optional) OpenAI API key