# Sombr UI primitives

Local design-system components (Kumo-style architecture: tokens + Base UI + Tailwind + this folder). **Do not** install `@cloudflare/kumo`.

## Browse in the app

**File → Design System** (shortcut **⌘⇧D** / **Ctrl+Shift+D**) opens a gallery in the main pane: color tokens, type scale, and live `ui/` examples. Use **Browser** in the chrome bar to return to the web view.

## Where things live

| Path | Role |
| --- | --- |
| `styles/tokens.css` | CSS variables (color, type, space, radius). Edit here to restyle. |
| `styles/index.css` | Tailwind import + `@theme` wiring tokens → utilities |
| `styles/app.css` | Layout / feature class names still migrating onto components |
| `ui/` | Button, Input, IconButton, Surface, Text, Textarea |
| `features/` | Screen pieces (sidebar, entity page, browser chrome, design system gallery, …) |
| `lib/` | Non-UI helpers (`cn`, classifyLink, formatters) |

## Add a component

1. Create `ui/my-thing.tsx` — compose Base UI if you need accessibility primitives (dialog, menu), style with Tailwind utilities that reference tokens (`bg-primary`, `text-muted`, `rounded-md`).
2. Export it from `ui/index.ts`.
3. Prefer token-backed utilities over hard-coded hex.
4. Use `cn()` from `lib/cn.ts` for class merges; `cva` for variants (see `button.tsx`).
5. Optionally add a live example on the Design System page (`features/design-system/DesignSystemPage.tsx`).

## Run

```bash
cd ~/Documents/GitHub/sombr
npm install
npm run dev
```

Look/feel: near-black chrome, Plus Jakarta Sans, compact 12px controls.
