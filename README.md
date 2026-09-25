# Sombr

Electron macOS app: browse the live web beside an entities library (people / projects / areas), flip into Safari-like Reader, and capture the current tab into an entity with a lightweight presence scan. Selecting an entity opens a full-pane newspaper dossier.

## Stack

- electron-vite + React + TypeScript
- **Design system:** CSS tokens + Tailwind CSS v4 + Base UI + local `src/renderer/src/ui/` (Kumo-style architecture; not `@cloudflare/kumo`)
- **File → Design System** (`⌘⇧D`) — in-app token + component gallery
- Plus Jakarta Sans
- Chromium `BrowserView` for real browsing
- Mozilla Readability + DOMPurify for Reader
- Entities as JSON under Electron `userData` (`entities.json`)
- **Settings…** (`⌘,`) — provider-agnostic AI API key / base URL / model (OpenAI-compatible)

## Run (macOS)

```bash
cd ~/Documents/GitHub/sombr
npm install
npm run dev
```

Configure AI via **Sombr → Settings…**, or optionally via env (`OPENAI_*` / `GEMINI_*`).

## Frontend layout

```
src/renderer/src/
  App.tsx                 # shell: state + IPC wiring
  styles/tokens.css       # edit colors/type/space here
  styles/index.css        # Tailwind + theme
  styles/app.css          # feature layout classes
  ui/                     # Button, Input, IconButton, Surface, Text…
  features/               # entities-sidebar, entity-page, browser-chrome, design-system, capture-draft, settings
  lib/                    # cn, classifyLink, formatters
```

See [`src/renderer/src/ui/README.md`](src/renderer/src/ui/README.md) for how to add a component. Open **File → Design System** in the running app for a live gallery.

## Layout

- **Left (~240px):** Entities — exploded-asterisk captures the current tab into a draft → Confirm. **File → Open Archive…** (`⌘⇧A`) for archived entities.
- **Center:** traffic-lights-only title bar, address chrome, Reader, live page. Selecting an entity (or **File → Design System**) replaces the browser with that pane; **Browser** returns to the web view.

## GitHub

https://github.com/ethanwatsonj/sombr
