# Sombr

Electron macOS app: browse the live web beside an entities library (people / projects / areas), flip into Safari-like Reader, and capture the current tab into an entity with a lightweight presence scan. Selecting an entity opens a full-pane dossier with an AI (or heuristic) profile.

**Design system work is deferred** until this interaction loop is proven.

## Stack

- electron-vite + React + TypeScript
- Chromium `BrowserView` for real browsing
- Mozilla Readability + DOMPurify for Reader
- Entities as JSON under Electron `userData` (`entities.json`); legacy notes JSON may still exist on disk but is not shown in the UI
- Entity capture digest: heuristic from URL + title + Readability/meta; optional Gemini when `GEMINI_API_KEY` is set
- Entity dossier profile: Gemini when keyed, else heuristic from capture digest + links (cached on the entity; Refresh to regenerate)
- **Manual collect** on the dossier: one-shot findings for created work + coverage (Gemini or heuristic); persisted on the entity
- Primary links render as Aside-style expandable preview cards (screenshot / og:image / excerpt)
- Optional agent HTTP when `OPENAI_API_KEY` is set (data layer retained; no persistent notes sidebar)

## Run (macOS)

```bash
cd ~/Documents/GitHub/sombr
npm install
npm run dev
```

Optional agent / digest / dossier env:

```bash
export OPENAI_API_KEY=...
export OPENAI_BASE_URL=https://api.openai.com/v1   # or local gateway
export OPENAI_MODEL=gpt-4o-mini
export GEMINI_API_KEY=...                          # Google AI Studio
export GEMINI_MODEL=gemini-2.0-flash
npm run dev
```

## Layout

- **Left (~240px):** Entities — **+** digests the current BrowserView tab into a capture draft (name / type / link / breakdown) → Confirm creates the entity and runs a lightweight presence scan. **File → Open Archive…** (`⌘⇧A`) shows archived entities in the same list (Done to leave).
- **Center (flex):** traffic-lights-only title bar (`hiddenInset`), address chrome, Reader, live page (BrowserView). Selecting an entity **replaces** the browser with a full dossier page (BrowserView hidden). Use **Browser** in the chrome (or ← Browser on the page) to return.

macOS menu bar app name is **Sombr** (`app.setName` + `productName`). Geist near-black chrome.

## After POC

When the loop feels right: entity-scoped activity, Gemini / Apple FM, tokens, typography — applied onto this shell, not before. Do not rebuild the old messaging notes sidebar.

## GitHub

https://github.com/ethanwatsonj/sombr
