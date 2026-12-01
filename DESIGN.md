# KomaSlate — Cinema Darkroom + Sharp Tool Craft (`DESIGN.md`)

Single source of truth for KomaSlate v2 visual system, component architecture, layout geometry, and interaction craft. Every UI surface in `web/` MUST conform strictly to this contract.

---

## 1. Design Philosophy & Principles

- **Obsidian Darkroom + Sharp Tool Craft**: A low-luminance obsidian darkroom neutral canvas (`#09090B`) with layered multi-tonal surfaces (`#111216` / `#181A20`), translucent luminance-tuned hairlines (`rgba(255,255,255,0.08)`), and subtle top specular catchlights (`inset 0 1px 0 var(--ks-specular)`) lets storyboard artwork and video frames carry 100% of the visual chroma. Zero decorative gradients or comic clutter; subtle `.ks-spotlight` overhead ambient light is reserved exclusively for HomePage framing, and `glass` buttons are reserved strictly for floating ShotCard hover docks.
- **Studio Neutral Chrome + Reserved Amber Accent**: Standard action buttons (`Button variant="primary"`) use crisp high-contrast Studio Neutral (`bg-ink text-ground`). Signature Amber (`Button variant="accent"`, `bg-amber text-amber-ink`) is reserved strictly for the single primary creation CTA and active playhead controls.
- **Contact-Sheet First**: The Contact Sheet occupies **≥ 85%** of the Studio viewport by default. Secondary workflows (Inspector, Cast Bible, Copilot, Settings, Export) live in crisp slide-over sheets or focused modal dialogs, supplemented by a `cmdk` global `CommandPalette`.
- **Creator-Native Language**: Primary UI copy is concise Chinese. Internal engine terms (`SQLite`, `pi-agent-core`, `BYOK`) never leak into creator-facing chrome.

---

## 2. Component Architecture

All interactive primitives live under `web/src/components/ui/` and are built on:
- **Headless Primitives**: `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-tabs`, `@radix-ui/react-slider`, `@radix-ui/react-switch`, `@radix-ui/react-select`, `@radix-ui/react-tooltip`, `@radix-ui/react-separator`, `@radix-ui/react-scroll-area`, `@radix-ui/react-slot`.
- **Variant & Class System**: `class-variance-authority` (`cva`) + `clsx` + `tailwind-merge` via `cn()` (`web/src/lib/cn.ts`).
- **Command / Toasts / Icons**: `cmdk`, `sonner`, and `@phosphor-icons/react`.
- **Brand Mark**: `web/src/components/BrandLogo.tsx` renders `/brand/komaslate-mark.png` paired with the `Instrument Serif` italic `wordmark` (`KomaSlate`), mirrored by the vector `/favicon.svg` (`#09090B` obsidian + `#F59E0B` amber + `#F4F4F5` slate 2x2 mark).

### Strict Architecture Bans
Outside `web/src/components/ui/`:
1. **Raw `<button>`** is banned — use `<Button>` (or Radix trigger `asChild` wrapping `<Button>`).
2. **Raw `<select>`** is banned — use `<Select>`, `<SelectTrigger>`, `<SelectValue>`, `<SelectContent>`, `<SelectItem>`.
3. **Raw `<input type="range">`** is banned — use `<Slider>`.
4. **Hand-rolled `fixed inset-0` backdrop `<div>` modals/drawers** are banned — use `<Dialog>` (modals) or `<Sheet>` (slide-over drawers).
5. **Raw `<input>` / `<textarea>`** should use `<Input>` / `<Textarea>` so focus rings, radii, and surface tokens remain uniform.
6. **Zero-Emoji Contract**: Unicode emojis and pictographs are strictly banned across all UI chrome, empty states, placeholders, and documentation — use `@phosphor-icons/react` semantic icons instead.

---

## 3. Color System (Cinema Darkroom & Light Mode)

Theme preference persists in `localStorage` under `komaslate.theme` (`"dark"` default | `"light"` via `[data-theme="light"]` on `<html>`).

| Token | CSS Variable | Dark (`:root`) | Light (`[data-theme="light"]`) | Tailwind Class Example | Semantic Role |
| --- | --- | --- | --- | --- | --- |
| `ground` | `--ks-ground` | `#09090B` | `#F8F8FA` | `bg-ground` | App canvas background |
| `surface` | `--ks-surface` | `#111216` | `#FFFFFF` | `bg-surface` | Cards, TopBar, Sheets |
| `surface-elevated` | `--ks-surface-elevated` | `#181A20` | `#FFFFFF` | `bg-surface-elevated` | Floating Dialogs, Popovers, Menus, CommandPalette, elevated controls |
| `surface-hover` | `--ks-surface-hover` | `#1C1F26` | `#F4F4F6` | `hover:bg-surface-hover` | Interactive surface hover fill |
| `sunken` | `--ks-sunken` | `#0D0E12` | `#F1F2F5` | `bg-sunken` | Inputs, wells, preview frames, inactive tracks |
| `hairline` | `--ks-hairline` | `rgba(255, 255, 255, 0.08)` | `rgba(9, 9, 11, 0.08)` | `border-hairline` | 1px translucent luminance-tuned structural borders & dividers |
| `border-strong` | `--ks-border-strong` | `rgba(255, 255, 255, 0.15)` | `rgba(9, 9, 11, 0.16)` | `border-border-strong` | Emphasized borders, focus-adjacent edges, dock outlines |
| `specular` | `--ks-specular` | `rgba(255, 255, 255, 0.06)` | `rgba(255, 255, 255, 0.9)` | `shadow-specular` | 1px top inset catchlight (`inset 0 1px 0 var(--ks-specular)`) |
| `dock-bg` | `--ks-dock-bg` | `rgba(17, 18, 22, 0.84)` | `rgba(255, 255, 255, 0.88)` | `bg-dock-bg` | Translucent floating transport/action docks |
| `ink` | `--ks-ink` | `#F4F4F5` | `#111114` | `text-ink` | Primary text, active icons, Studio Neutral `primary` button fill |
| `muted` | `--ks-muted` | `#A1A1AA` | `#52525B` | `text-muted` | Secondary metadata, labels, inactive icons |
| `subtle` | `--ks-subtle` | `#71717A` | `#71717A` | `text-subtle` | Placeholders, disabled hints, tertiary captions |
| `amber` | `--ks-amber` | `#F59E0B` | `#D97706` | `bg-amber` / `text-amber` | Reserved primary creation CTA (`accent`), Lock state, Active selection, Playhead |
| `amber-hover` | `--ks-amber-hover` | `#FBBF24` | `#B45309` | `hover:bg-amber-hover` | Reserved `accent` CTA hover fill |
| `amber-ink` | `--ks-amber-ink` | `#09090B` | `#FFFFFF` | `text-amber-ink` | High-contrast ink on `amber` fill |
| `amber-soft` | `--ks-amber-soft` | `rgba(245, 158, 11, 0.12)` | `rgba(217, 119, 6, 0.10)` | `bg-amber-soft` | Active pill tint, amber badge fill, subtle highlight |
| `info` | `--ks-info` | `#3B82F6` | `#2563EB` | `text-info` / `bg-info` | Active job progress & informational status |
| `success` | `--ks-success` | `#10B981` | `#059669` | `text-success` / `bg-success` | Ready state, verified connection |
| `error` | `--ks-error` | `#EF4444` | `#DC2626` | `text-error` / `bg-error` | Error state, destructive action |

Additional surface utilities in `web/src/index.css`:
- `.ks-spotlight`: Subtle dual radial ambient spotlight used on HomePage (`rgba(245, 158, 11, 0.065)` + top white/ink wash).

---

## 4. Typography Scale & Tabular Numerals

### Font Stacks (Bundled Locally — Zero External Font Dependency)
- **UI Sans (`font-sans`)**: `@fontsource-variable/geist` (`"Geist Variable"`) + `"PingFang SC"`, `"Hiragino Sans GB"`, `"Noto Sans CJK SC"`, `"Microsoft YaHei"`, `system-ui`, `sans-serif`.
- **Monospace (`font-mono`)**: `@fontsource-variable/geist-mono` (`"Geist Mono Variable"`) + `ui-monospace`, `SFMono-Regular`, `Menlo`, `monospace` (with `tabular-nums` for all timecodes, shot codes, seeds, and counters).
- **Editorial Wordmark (`font-wordmark`)**: `@fontsource/instrument-serif` (`"Instrument Serif"`, `400-italic.css`, `Georgia`, `serif`) — reserved exclusively for the `KomaSlate` `BrandLogo` wordmark (`translate="no"`).

### Hard 12px Floor
**Arbitrary sub-12px classes (`text-[9px]`, `text-[10px]`, `text-[11px]`) are strictly banned across all pages and components.**

| Token | Font Size | Line Height | Tailwind Class | Usage |
| --- | --- | --- | --- | --- |
| `xs` | `12px` | `16px` | `text-xs` | Shot codes, badges, timestamps, keycaps, micro-labels (FLOOR) |
| `sm` | `13px` | `18px` | `text-sm` | Default workbench controls, buttons, inputs, dense metadata |
| `base` | `14px` | `20px` | `text-base` | Body copy, prompt editors, drawer descriptions |
| `md` | `15px` | `22px` | `text-md` | Card headers, sub-section headings |
| `lg` | `18px` | `24px` | `text-lg` | Drawer / Dialog titles, project headers |
| `xl` | `20px` | `28px` | `text-xl` | Page section headings |
| `2xl` | `24px` | `32px` | `text-2xl` | Home hero title |

### Mandatory `tabular-nums`
All shot codes (`S01`), durations (`3.0s`), timecodes (`00:01:24.0`), seeds (`#482910`), progress percentages (`75%`), and counters (`(4)`) MUST apply `.tabular-nums` (`tabular-nums`).

---

## 5. Spacing & Layout Geometry

### Strict 4px Grid
All spacing uses the 4px cadence: `4px` (`1`), `8px` (`2`), `12px` (`3`), `16px` (`4`), `20px` (`5`), `24px` (`6`), `32px` (`8`).

### Fixed Chrome Dimensions
| Region | Height / Width | Tailwind Token | Notes |
| --- | --- | --- | --- |
| `TopBar` | `48px` height | `h-12` | Single-row studio & home header |
| `SubToolbar` | `44px` height | `h-11` | ContactSheet filter, density zoom, reorder, add shot |
| `AnimaticRail` | `56px` height | `h-14` | Fixed bottom transport bar (`Space`, scrub, subtitle, audio) |
| `InspectorDrawer` | `440px` width | `SheetContent size="md"` (`w-[440px]`) | Shot detail, prompt/dialogue/seed/cast, VersionCompare |
| `CastDrawer` | `440px` width | `SheetContent size="md"` (`w-[440px]`) | Project `stylePrompt` + Character Bible |
| `CopilotDrawer` | `440px` width | `SheetContent size="md"` (`w-[440px]`) | Streamed AI director assistant + confirmation cards |
| `SettingsDrawer` | `560px` width | `SheetContent size="lg"` (`w-[560px]`) | 4 independent capability tabs (`Text`, `Image`, `Video`, `TTS`) |
| `ExportModal` | `600px` max-width | `DialogContent className="max-w-[600px]"` | Track ① MP4 render + Track ② NLE ZIP pack |

### Contact Sheet & ShotCard Proportions
- **ContactSheet default area**: **≥ 85%** of Studio viewport.
- **ContactSheet padding**: `20px` (`p-5`).
- **Grid gap**: `16px` (`gap-4`) at `3`–`4` columns; `12px` (`gap-3`) at `5`–`6` columns.
- **ShotCard body padding**: `12px` (`p-3`).
- **ShotCard artwork ratio**: **≥ 65%** of total card area, faithfully matching project aspect ratio (`16:9`, `9:16`, `1:1`, `4:3`).
- **Density adaptation**: At `5`–`6` columns, secondary summary copy collapses smoothly while **never hiding the artwork thumbnail or `S01` badge**.

---

## 6. Control Sizing, Radius, Elevation & Z-Index

### Control Heights
| Size | Dimensions | Tailwind | Role |
| --- | --- | --- | --- |
| `sm` | `28px` height | `h-7` | Compact inline actions, badges-with-action, dense toolbars |
| `md` | `32px` height | `h-8` | **Default** workbench control (buttons, inputs, selects, triggers) |
| `lg` | `36px` height | `h-9` | Hero / primary modal CTA |
| `icon` | `32px × 32px` | `h-8 w-8` | Standard icon-only button |
| `icon-sm` | `28px × 28px` | `h-7 w-7` | Compact icon-only button inside cards / headers |

### Border Radius
| Token | Value | Tailwind | Usage |
| --- | --- | --- | --- |
| `sm` | `4px` | `rounded-sm` | Badges, `<Kbd>`, micro tags |
| `md` | `6px` | `rounded-md` | Buttons, inputs, textareas, selects, shot cards |
| `lg` | `8px` | `rounded-lg` | Dialogs, sheets, popovers, dropdown menus |

### Elevation, Specular Highlights & Borders
- **Flat cards & docked panels**: `1px solid var(--ks-hairline)` only — no drop shadow.
- **Controls, inputs & badges**: `1px solid var(--ks-hairline)` + `shadow-specular` (`inset 0 1px 0 var(--ks-specular)`).
- **Floating popovers / dropdowns / tooltips**: `1px solid var(--ks-hairline)` + `bg-surface-elevated` + `shadow-popover` (includes `shadow-specular`).
- **Floating docks & CommandPalette**: `bg-dock-bg` / `bg-surface-elevated` + `shadow-dock` (`0 16px 40px -8px rgba(0,0,0,0.55), 0 0 0 1px var(--ks-border-strong)`).
- **Slide-over drawers & modal dialogs**: `1px solid var(--ks-hairline)` + `shadow-modal` (includes `shadow-specular`).

### Button Variants (`web/src/components/ui/Button.tsx`)
- `primary`: Studio Neutral (`bg-ink text-ground shadow-specular hover:bg-ink/90`) — default primary workbench action.
- `accent`: Signature Amber (`bg-amber text-amber-ink shadow-specular hover:bg-amber-hover`) — reserved strictly for the single primary creation CTA or active playhead control.
- `secondary`: Elevated Neutral (`border-hairline bg-surface-elevated text-ink shadow-specular hover:bg-surface-hover hover:border-border-strong`).
- `ghost`: Quiet Icon/Chrome trigger (`text-muted hover:bg-surface-hover hover:text-ink`).
- `outline`: Bordered Neutral (`border-hairline bg-transparent text-ink hover:bg-surface-hover hover:border-border-strong`).
- `glass`: Floating media overlay (`border-white/15 bg-black/75 text-white backdrop-blur-md shadow-specular hover:bg-black/90`) — for floating ShotCard hover docks.
- `danger`: Destructive confirmation (`border-error/40 bg-error/15 text-error hover:bg-error/25`).

### Control Craft (`Sheet`, `Slider`, `CommandPalette`)
- **`SheetContent`**: Prevents initial auto-focus on header buttons (`onOpenAutoFocus` prevents child focus and focuses the sheet container) so header tooltips never pop open involuntarily when opening a drawer.
- **`Slider`**: Sleek `h-1` track with `size-3` circular thumb growing to `size-3.5` on hover/active with crisp amber ring.
- **`CommandPalette` (`web/src/components/CommandPalette.tsx`)**: `cmdk` + Radix `Dialog` (`z-modal`) grouping `快速操作`, `分镜镜头`, and `角色圣经` with `Kbd` hints and `12px` floor.

### Semantic Z-Index Tokens
**Arbitrary `z-[...]` classes are banned.** Always use semantic tokens defined in `tailwind.config.ts`:

| Token | Value | Tailwind Class | Layer |
| --- | --- | --- | --- |
| `topbar` | `20` | `z-topbar` | Studio & Home TopBar |
| `rail` | `20` | `z-rail` | Bottom AnimaticRail |
| `drawer` | `40` | `z-drawer` | Slide-over Sheet overlay & content |
| `modal` | `50` | `z-modal` | Center Dialog overlay & content |
| `popover` | `60` | `z-popover` | Select content, DropdownMenu content, Command popovers |
| `tooltip` | `70` | `z-tooltip` | Tooltips (always above drawers/modals/popovers) |

---

## 7. Iconography & Brand Assets Contract

- **Library**: `@phosphor-icons/react` ONLY. No custom hand-drawn icon SVGs unless representing the brand mark (`BrandLogo` / `favicon.svg`).
- **Global Context & Semantic Weights**: `web/src/main.tsx` wraps `<App />` in `<IconContext.Provider value={{ weight: "regular", size: 16 }}>`. Do NOT pass `strokeWidth` to Phosphor icons (Phosphor uses `weight`):
  - `weight="regular"` — default for all workbench controls, navigation, and toolbar actions
  - `weight="fill"` — reserved strictly for active / locked / playing states (`LockSimple`, `Play`, `Pause`)
  - `weight="duotone"` — reserved for empty states (`EmptyState` / missing-frame wells) and AI/hero highlights (`FilmSlate`, `Sparkle`, `Image`)
- **4 Strict Sizes**:
  - `14px` (`size-3.5`) — inside `sm` buttons, badges, inline metadata
  - `16px` (`size-4`) — default inside `md`/`lg` buttons, inputs, menu items, headers
  - `18px` (`size-[18px]`) — TopBar / AnimaticRail primary transport icons
  - `20px` (`size-5`) — EmptyState & modal hero icons
- **Brand Assets**:
  - `/brand/komaslate-mark.png` + `/favicon.svg` (obsidian `#09090B` + amber `#F59E0B` + white `#F4F4F5` 2x2 storyboard clapper mark), rendered in both Home and Studio TopBars via `BrandLogo` (`size="md"` on Home, `size="sm"` on Studio).
- **Zero-Emoji Contract**: Strictly zero Unicode emojis in UI copy, placeholders, button labels, or documentation.

---

## 8. Interaction, Focus & Motion

- **Timing & Easing**: `150ms cubic-bezier(0.22, 1, 0.36, 1)` (`duration-150 ease-craft`) for color, border, opacity, and drawer/dialog transitions.
- **Focus Ring (Universal)**:
  `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/70 focus-visible:ring-offset-1 focus-visible:ring-offset-ground`
- **Motion Discipline**: Zero card hover bounce/scale (`scale-*` on ShotCards is banned). Border & subtle surface transitions only.
- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` collapses all animation and transition durations to `0.01ms`.

---

## 9. Keyboard Shortcuts (Studio)

All single-key and navigation shortcuts are **strictly ignored** when focus is inside `input`, `textarea`, `select`, or `[contenteditable]`, or when an open modal/sheet handles `Esc`.

- `Space`: Play / pause Animatic on Contact Sheet
- `←` / `→`: Previous / next shot
- `R`: Retake keyframe for selected shot
- `L`: Toggle lock for selected shot
- `Cmd/Ctrl + K`: Toggle Copilot drawer (`⌘K`)
- `Esc`: Close active drawer / modal (handled natively by Radix Dialog)
