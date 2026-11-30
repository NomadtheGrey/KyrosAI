# Design Guidelines: Premium AI Chat Application

## Design Approach
**Reference-Based:** Draw inspiration from ChatGPT, Claude, and Linear for a polished AI chat experience. Combine ChatGPT's conversation-focused layout with Linear's refined typography and Claude's breathing room.

## Layout System

**Core Spacing Units:** Tailwind spacing of 2, 4, 6, and 8 for consistency
- Component padding: p-4 (mobile), p-6 (desktop)
- Section spacing: space-y-4 (messages), space-y-6 (sections)
- Container gaps: gap-4 (mobile), gap-6 (desktop)

**Layout Structure:**
- Sidebar: Fixed width 280px (desktop), full overlay (mobile)
- Main chat area: Flex-grow with max-w-3xl centered content
- Message bubbles: max-w-2xl for optimal reading
- Input area: Sticky bottom with backdrop-blur

## Typography

**Font System:**
- Primary: Inter or SF Pro (via Google Fonts CDN)
- Monospace: JetBrains Mono (for code blocks)

**Hierarchy:**
- App title/logo: text-lg font-semibold
- Message content: text-base leading-relaxed
- Timestamps: text-xs text-opacity-60
- Button labels: text-sm font-medium
- Code blocks: text-sm font-mono

## Component Library

**Navigation:**
- Collapsible sidebar with smooth slide animation (300ms ease-out)
- Hamburger menu icon (24px) with ripple effect on mobile
- Project/conversation list items: h-10 rounded-lg with hover states
- Active conversation: subtle background with 2px left border accent

**Messages:**
- User messages: Right-aligned, rounded-2xl bubbles with theme accent background
- AI messages: Left-aligned, rounded-2xl with subtle background fill
- Message spacing: mb-4 between messages, mb-6 between conversation groups
- Typing indicator: 3 animated dots with stagger effect
- Routing banners: Pill-shaped tags with icon + text, positioned above AI response

**Input Area:**
- Textarea: min-h-12 max-h-40 with auto-grow
- Send button: 40px square, rounded-xl with icon
- File upload: Drag-drop zone with dashed border (mobile: button only)
- Focus state: ring-2 with theme accent color

**File/Image Cards:**
- Compact card with file icon + name + size
- Image previews: aspect-video rounded-lg with caption overlay
- Generated image: Full-width card with "Generated with Flux" badge

**Theme Selector:**
- Dropdown with 12 theme swatches (16px circles with preview colors)
- Selected theme: check mark overlay
- Position: Top-right of sidebar

**Buttons & Controls:**
- Primary action: h-10 px-6 rounded-xl with theme accent
- Secondary: h-10 px-6 rounded-xl border with theme border color
- Icon buttons: h-9 w-9 rounded-lg
- Copy button: Absolute top-right in code blocks, fade in on hover

## Responsive Behavior

**Mobile (< 768px):**
- Sidebar: Full-screen overlay with slide-from-left animation
- Message bubbles: 90% max-width for thumb reach
- Input area: Fixed bottom with safe-area-inset-bottom
- Tap targets: Minimum 44px height
- Navigation: Bottom sheet for theme selector

**Desktop (≥ 768px):**
- Sidebar: Persistent, collapsible to 64px icon-only mode
- Split layout: Sidebar | Chat (flex-1)
- Hover states: Subtle scale (1.02) and brightness shifts
- Keyboard shortcuts: Visual hints on hover

## Theme System Architecture

**12 Themes via CSS Variables:**
Each theme defines: `--primary`, `--background`, `--surface`, `--text`, `--text-secondary`, `--border`, `--accent`

- Midnight Black: Pure blacks with blue accents
- Grok Purple: Deep purples with cyan highlights  
- Claude Gray: Warm grays with orange accents
- Emerald Night: Dark greens with mint accents
- Retro Neon: Dark base with vibrant neon colors
- Ocean Deep: Navy blues with aqua accents
- Forest Calm: Dark olive with sage highlights
- Sunset Glow: Dark warm tones with coral accents
- Minimal White: Light mode with subtle grays
- Solarized Dark: Classic Solarized palette
- Dracula: Popular purple-pink theme
- Nord: Arctic-inspired blues and grays

## Animations (Minimal & Purposeful)

**Use sparingly:**
- Sidebar toggle: 300ms slide with ease-out
- Message appearance: Fade-up 200ms with stagger (50ms delay per message)
- Typing indicator: Pulse animation on dots (1s infinite)
- Theme switch: 150ms color transition on all elements
- Button interactions: 100ms scale + shadow on active state
- No scroll animations, no parallax, no excessive motion

## Accessibility

**Consistent Implementation:**
- Focus indicators: 2px ring with 2px offset in theme accent
- ARIA labels: On all interactive elements (hamburger, theme selector, file upload)
- Keyboard navigation: Tab order follows visual hierarchy
- Touch targets: 44px minimum on mobile
- Color contrast: Maintain WCAG AA on all themes (4.5:1 text, 3:1 UI)
- Screen reader: Announce message role (user/assistant), typing status

## Polish Details

- Scroll-to-bottom button: Appears when scrolled up >200px
- Message timestamps: Fade in on hover
- Connection status: Subtle indicator in input area
- Empty states: Centered illustrations with helpful CTAs
- Loading states: Skeleton screens for conversation list
- Backdrop blur: On overlays and sticky elements for depth
- Shadow hierarchy: Subtle (sidebar), medium (cards), strong (modals)