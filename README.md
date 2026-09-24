# Browser Notes POC

Electron macOS POC: browse the live web beside a messaging-style notes thread, flip into Safari-like Reader, capture clips locally, and ask a thin agent to summarize / outline / draft.

**Design system work is deferred** until this interaction loop is proven.

## Stack

- electron-vite + React + TypeScript
- Chromium `BrowserView` for real browsing
- Mozilla Readability + DOMPurify for Reader
- Notes as JSON under Electron `userData`
- Agent: OpenAI-compatible HTTP when `OPENAI_API_KEY` is set; otherwise a deterministic offline stub

## Run (macOS)

```bash
cd ~/Documents/GitHub/browser-notes-poc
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

- **Left:** back / forward / reload, address bar, Reader toggle, live page (BrowserView) or Reader article
- **Right (~360px):** notes thread (user / clip / agent) + Capture page · Capture selection · Summarize · Outline · Draft note

## After POC

When the loop feels right: tokens, typography, messaging components, Reader typography, capture cards — applied onto this shell, not before.

## GitHub

https://github.com/ethanwatsonj/browser-notes-poc
