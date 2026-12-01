# KomaSlate — Cinema Darkroom + Sharp Tool Craft (`DESIGN.md`)

Single source of truth for KomaSlate v2 visual system, component architecture, layout geometry, and interaction craft. Every UI surface in `web/` MUST conform strictly to this contract.

---

## 1. Design Philosophy & Principles

- **Cinema Darkroom + Sharp Tool Craft**: A low-luminance darkroom neutral canvas (`#0B0C0E`) lets storyboard artwork and video frames carry 100% of the visual chroma. Zero glassmorphism, zero neon node wires, zero decorative gradients, zero comic clutter.
- **Contact-Sheet First**: The Contact Sheet occupies **≥ 85%** of the Studio viewport by default. Secondary workflows (Inspector, Cast Bible, Copilot, Settings, Export) live in crisp slide-over sheets or focused modal dialogs.
- **Creator-Native Language**: Primary UI copy is concise Chinese. Internal engine terms (`SQLite`, `pi-agent-core`, `BYOK`) never leak into creator-facing chrome.

---

## 2. Component Architecture

All interactive primitives live under `web/src/components/ui/` and are built on:
- **Headless Primitives**: `@radix-ui/react-dialog`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-tabs`, `@radix-ui/react-slider`, `@radix-ui/react-switch`, `@radix-ui/react-select`, `@radix-ui/react-tooltip`, `@radix-ui/react-separator`, `@radix-ui/react-scroll-area`, `@radix-ui/react-slot`.
- **Variant & Class System**: `class-variance-authority` (`cva`) + `clsx` + `tailwind-merge` via `cn()` (`web/src/lib/cn.ts`).
- **Command / Toasts / Icons**: `cmdk`, `sonner`, and `lucide-react`.

### Strict Architecture Bans
Outside `web/src/components/ui/`:
1. **Raw `<button>`** is banned — use `<Button>` (or Radix trigger `asChild` wrapping `<Button>`).
2. **Raw `<select>`** is banned — use `<Select>`, `<SelectTrigger>`, `<SelectValue>`, `<SelectContent>`, `<SelectItem>`.
3. **Raw `<input type="range">`** is banned — use `<Slider>`.
4. **Hand-rolled `fixed inset-0` backdrop `<div>` modals/drawers** are banned — use `<Dialog>` (modals) or `<Sheet>` (slide-over drawers).
5. **Raw `<input>` / `<textarea>`** should use `<Input>` / `<Textarea>` so focus rings, radii, and surface tokens remain uniform.

---

## 3. Color System (Cinema Darkroom & Light Mode)

Theme preference persists in `localStorage` under `komaslate.theme` (`"dark"` default | `"light"` via `[data-theme="light"]` on `<html>`).

| Token | CSS Variable | Dark (`:root`) | Light (`[data-theme="light"]`) | Tailwind Class Example | Semantic Role |
| --- | --- | --- | --- | --- | --- |
| `ground` | `--ks-ground` | `#0B0C0E` | `#FAFAFA` | `bg-ground` | App canvas background |
| `surface` | `--ks-surface` | `#121418` | `#FFFFFF` | `bg-surface` | Cards, TopBar, Sheets, Dialogs |
| `surface-hover` | `--ks-surface-hover` | `#181B21` | `#F9FAFB` | `hover:bg-surface-hover` | Interactive surface hover fill |
| `sunken` | `--ks-sunken` | `#1A1D23` | `#F3F4F6` | `bg-sunken` | Inputs, wells, preview frames, inactive tabs |
| `hairline` | `--ks-hairline` | `#262A33` | `#E5E7EB` | `border-hairline` | 1px crisp structural borders & dividers |
| `border-strong` | `--ks-border-strong` | `#374151` | `#D1D5DB` | `border-border-strong` | Emphasized borders, focus-adjacent edges |
| `ink` | `--ks-ink` | `#F3F4F6` | `#111827` | `text-ink` | Primary text & active icons |
| `muted` | `--ks-muted` | `#9CA3AF` | `#6B7280` | `text-muted` | Secondary metadata, labels, inactive icons |
| `subtle` | `--ks-subtle` | `#6B7280` | `#9CA3AF` | `text-subtle` | Placeholders, disabled hints, tertiary captions |
| `amber` | `--ks-amber` | `#F59E0B` | `#D97706` | `bg-amber` / `text-amber` | Primary CTA, Lock state, Active selection, Playhead |
| `amber-hover` | `--ks-amber-hover` | `#FBBF24` | `#B45309` | `hover:bg-amber-hover` | Primary CTA hover fill |
| `amber-ink` | `--ks-amber-ink` | `#0B0C0E` | `#FFFFFF` | `text-amber-ink` | High-contrast ink on `amber` fill |
| `amber-soft` | `--ks-amber-soft` | `rgba(245, 158, 11, 0.14)` | `rgba(217, 119, 6, 0.12)` | `bg-amber-soft` | Active pill tint, amber badge fill, subtle highlight |
| `info` | `--ks-info` | `#3B82F6` | `#2563EB` | `text-info` / `bg-info` | Active job progress & informational status |
| `success` | `--ks-success` | `#10B981` | `#059669` | `text-success` / `bg-success` | Ready state, verified connection |
| `error` | `--ks-error` | `#EF4444` | `#DC2626` | `text-error` / `bg-error` | Error state, destructive action |

---

## 4. Typography Scale & Tabular Numerals

### Font Stacks (Bundled Locally — Zero External Font Dependency)
- **UI Sans (`font-sans`)**: `@fontsource/inter` (`400`, `500`, `600`, `700`) + `"PingFang SC"`, `"Hiragino Sans GB"`, `"Microsoft YaHei"`, `system-ui`, `sans-serif`.
- **Monospace (`font-mono`)**: `@fontsource/jetbrains-mono` (`400`, `500`, `600`) + `ui-monospace`, `SFMono-Regular`, `Menlo`, `monospace`.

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

### Elevation & Borders
- **Flat cards & docked panels**: `1px solid var(--ks-hairline)` only — no drop shadow.
- **Floating popovers / dropdowns / tooltips**: `1px solid var(--ks-hairline)` + `shadow-popover`.
- **Slide-over drawers & modal dialogs**: `1px solid var(--ks-hairline)` + `shadow-modal`.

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

## 7. Iconography Contract

- **Library**: `lucide-react` ONLY. No custom hand-drawn icon SVGs unless representing brand mark.
- **Stroke weight**: Uniform `strokeWidth={1.5}` on all UI icons.
- **4 Strict Sizes**:
  - `14px` (`size-3.5`) — inside `sm` buttons, badges, inline metadata
  - `16px` (`size-4`) — default inside `md`/`lg` buttons, inputs, menu items, headers
  - `18px` (`size-[18px]`) — TopBar / AnimaticRail primary transport icons
  - `20px` (`size-5`) — EmptyState & modal hero icons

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
