# Sombr

Electron macOS app: browse the live web beside an entities library (people / projects / areas), flip into Safari-like Reader, and capture the current tab into an entity with a lightweight presence scan. Selecting an entity opens a full-pane dossier with an AI (or heuristic) profile.

**Design system work is deferred** until this interaction loop is proven.

## Stack

- electron-vite + React + TypeScript
- Chromium `BrowserView` for real browsing
- Mozilla Readability + DOMPurify for Reader
- Entities as JSON under Electron `userData` (`entities.json`); legacy notes JSON may still exist on disk but is not shown in the UI
- **Settings…** (`⌘,`) — provider-agnostic AI API key / base URL / model (OpenAI-compatible); encrypted with `safeStorage` when available
- Entity AI (profile, Manual collect, digest refine) uses Settings first, then env (`OPENAI_*` / `GEMINI_*`) as fallback
- Primary links render as Aside-style expandable preview cards (screenshot / og:image / excerpt)
- Optional notes/agent data layer retained (no persistent notes sidebar)

## Run (macOS)

```bash
cd ~/Documents/GitHub/sombr
npm install
npm run dev
```

Configure AI via **Sombr → Settings…**, or optionally via env:

```bash
export OPENAI_API_KEY=...
export OPENAI_BASE_URL=https://api.openai.com/v1   # or local / Gemini OpenAI-compat proxy
export OPENAI_MODEL=gpt-4o-mini
# or:
export GEMINI_API_KEY=...
export GEMINI_MODEL=gemini-2.0-flash
npm run dev
```

## Layout

- **Left (~240px):** Entities — exploded-asterisk control digests the current tab into a capture draft → Confirm creates the entity and runs a presence scan. **File → Open Archive…** (`⌘⇧A`) shows archived entities.
- **Center (flex):** traffic-lights-only title bar (`hiddenInset`), address chrome, Reader, live page (BrowserView). Selecting an entity **replaces** the browser with a full dossier (link previews, AI profile, Manual collect).

macOS menu bar app name is **Sombr**. Geist near-black chrome.

## GitHub

https://github.com/ethanwatsonj/sombr
