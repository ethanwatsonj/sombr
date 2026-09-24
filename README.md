# Sombr

Electron macOS app: browse the live web beside a messaging-style notes thread, keep a local library of entities (people / projects / areas), flip into Safari-like Reader, capture clips locally, and ask a thin agent to summarize / outline / draft.

**Design system work is deferred** until this interaction loop is proven.

## Stack

- electron-vite + React + TypeScript
- Chromium `BrowserView` for real browsing
- Mozilla Readability + DOMPurify for Reader
- Notes + entities as JSON under Electron `userData` (`notes-thread.json`, `entities.json`)
- Agent: OpenAI-compatible HTTP when `OPENAI_API_KEY` is set; otherwise a deterministic offline stub
- Entity capture digest: heuristic from URL + title + Readability/meta; optional Gemini when `GEMINI_API_KEY` is set

## Run (macOS)

```bash
cd ~/Documents/GitHub/sombr
npm install
npm run dev
```

Optional agent env:

```bash
export OPENAI_API_KEY=...
export OPENAI_BASE_URL=https://api.openai.com/v1   # or local gateway
export OPENAI_MODEL=gpt-4o-mini
npm run dev
```

## Layout

- **Left (~240px):** Entities — **+** digests the current BrowserView tab into a capture draft (name / type / link / breakdown) → Confirm creates the entity and runs a lightweight presence scan; no DnD
- **Center:** traffic-lights-only title bar (`hiddenInset`), address chrome, Reader, live page (BrowserView)
- **Right (~360px):** notes thread (user / clip / agent) + Capture page · Capture selection · Summarize · Outline · Draft note

macOS menu bar app name is **Sombr** (`app.setName` + `productName`).

## After POC

When the loop feels right: entity-scoped agent search, Gemini / Apple FM, tokens, typography, messaging components — applied onto this shell, not before.

## GitHub

https://github.com/ethanwatsonj/sombr
