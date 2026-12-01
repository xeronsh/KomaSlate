# KomaSlate — Cinema Darkroom + Sharp Tool Craft (`DESIGN.md`)

Single source of truth for KomaSlate v2 visual system, component architecture, layout geometry, and interaction craft. Every UI surface in `web/` MUST conform strictly to this contract.

---

## 1. Design Philosophy & Principles

- **Obsidian Darkroom + Sharp Tool Craft**: A low-luminance obsidian darkroom neutral canvas (`#09090B`) with layered multi-tonal surfaces (`#111216` / `#181A20`), translucent luminance-tuned hairlines (`rgba(255,255,255,0.08)`), and subtle top specular catchlights (`inset 0 1px 0 var(--ks-specular)`) lets storyboard artwork and video frames carry 100% of the visual chroma. Zero decorative gradients or comic clutter; `glass` buttons are reserved strictly for floating media hover docks.
- **Studio Neutral Chrome + Reserved Amber Accent**: Standard action buttons (`Button variant="primary"`) use crisp high-contrast Studio Neutral (`bg-ink text-ground`). Signature Amber (`Button variant="accent"`, `bg-amber text-amber-ink`) is reserved strictly for the single primary creation CTA (`CreateProjectDialog`) and active playhead / lock controls.
- **Studio Console & Dual-Mode Workstation**:
  - **Home Console (`HomePage` + `CreateProjectDialog`)**: Full-height split shell (`h-dvh`) with a slim `228px` Studio Rail (brand mark, `+ 新建分镜`, navigation, 1-click 4-theme swatch strip) paired with a spacious 3-column Portfolio Gallery (`项目片场`) and live search. Creation lives inside the focused `CreateProjectDialog` (`max-w-xl`) featuring 4 real cinema visual style cards (`/styles/cinematic.jpg`, `/styles/anime.jpg`, `/styles/closeup.jpg`, `/styles/noir.jpg`), segmented aspect ratio selector, and `⌘Enter` submit.
  - **Director Workstation (`TopBar` + `MonitorStage` + `FilmstripTrack` + `DockedInspector` / `ContactSheet`)**: Viewport-locked `h-dvh` workspace anchored by an ultra-clean `48px` (`h-12`) `TopBar` with a 2-segment mode switcher (`监视器` `monitor` | `全景灯箱` `grid`), `⋯` Studio Overflow menu, and right inspector toggle (`SidebarSimple`). `monitor` mode centers the big `MonitorStage` viewport + integrated `44px` transport strip over a `156px` horizontal 35mm `FilmstripTrack`, flanked by a persistent `348px` auto-saving `DockedInspector` (`600ms` debounce, inline `VersionCompare`). `grid` mode switches the center pane to the `ContactSheet` lightbox; double-clicking any `ShotCard` jumps directly into `monitor` mode on that shot.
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

## 3. Color System (4 Curated Luxury Studio Themes)

Theme preference persists in `localStorage` under `komaslate.theme` (`"obsidian"` default, applied via `document.documentElement.dataset.theme`). Legacy `"dark"` migrates automatically to `"obsidian"` and legacy `"light"` migrates to `"archival"`.

### Theme Presets (`STUDIO_THEMES` in `web/src/stores/studioStore.ts`)
| ID | Label | Polarity | Ground | Surface | Elevated / Sunken | Ink | Muted | Accent (`--ks-amber`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `obsidian` | 黑曜暗房 | Dark (`color-scheme: dark`) | `#09090B` | `#111216` | `#181A20` / `#0D0E12` | `#F4F4F5` | `#A1A1AA` | `#F59E0B` (Cinema Amber) |
| `velvet` | 胶片丝绒 | Warm Dark (`color-scheme: dark`) | `#0E0C0A` | `#171411` | `#201C18` / `#120F0C` | `#F3EFE9` | `#A89F94` | `#D4A85F` (Muted Gold) |
| `archival` | 档案纸本 | Warm Light (`color-scheme: light`) | `#F4EFE6` | `#FCF9F4` | `#FFFFFF` / `#EAE3D7` | `#1C1A17` | `#6E665C` | `#B84A2D` (Deep Terracotta) |
| `industrial` | 工业机台 | Neutral Light (`color-scheme: light`) | `#ECEDF0` | `#F8F9FB` | `#FFFFFF` / `#E2E4E9` | `#16171B` | `#5E616C` | `#E5481F` (Signal Vermilion) |

### Semantic Token Reference
| Token | CSS Variable | Obsidian (`:root`) | Velvet | Archival | Industrial | Semantic Role |
| --- | --- | --- | --- | --- | --- | --- |
| `ground` | `--ks-ground` | `#09090B` | `#0E0C0A` | `#F4EFE6` | `#ECEDF0` | App canvas background |
| `surface` | `--ks-surface` | `#111216` | `#171411` | `#FCF9F4` | `#F8F9FB` | Cards, TopBar, Sheets |
| `surface-elevated` | `--ks-surface-elevated` | `#181A20` | `#201C18` | `#FFFFFF` | `#FFFFFF` | Floating Dialogs, Popovers, Menus, CommandPalette |
| `surface-hover` | `--ks-surface-hover` | `#1C1F26` | `#26211C` | `#EFE9DE` | `#EEF0F4` | Interactive surface hover fill |
| `sunken` | `--ks-sunken` | `#0D0E12` | `#120F0C` | `#EAE3D7` | `#E2E4E9` | Inputs, wells, preview frames, skeletons |
| `hairline` | `--ks-hairline` | `rgba(255,255,255,0.08)` | `rgba(243,239,233,0.09)` | `rgba(28,26,23,0.10)` | `rgba(22,23,27,0.10)` | 1px translucent luminance-tuned structural borders |
| `border-strong` | `--ks-border-strong` | `rgba(255,255,255,0.15)` | `rgba(243,239,233,0.16)` | `rgba(28,26,23,0.18)` | `rgba(22,23,27,0.18)` | Emphasized borders, dock outlines |
| `specular` | `--ks-specular` | `rgba(255,255,255,0.06)` | `rgba(243,239,233,0.07)` | `rgba(255,255,255,0.85)` | `rgba(255,255,255,0.90)` | 1px top inset catchlight (`inset 0 1px 0 var(--ks-specular)`) |
| `dock-bg` | `--ks-dock-bg` | `rgba(17,18,22,0.84)` | `rgba(23,20,17,0.86)` | `rgba(252,249,244,0.88)` | `rgba(248,249,251,0.88)` | Translucent floating transport/action docks |
| `ink` | `--ks-ink` | `#F4F4F5` | `#F3EFE9` | `#1C1A17` | `#16171B` | Primary text, active icons, `primary` button fill |
| `muted` | `--ks-muted` | `#A1A1AA` | `#A89F94` | `#6E665C` | `#5E616C` | Secondary metadata, labels, inactive icons |
| `subtle` | `--ks-subtle` | `#71717A` | `#786F65` | `#92897D` | `#858995` | Placeholders, disabled hints, tertiary captions |
| `amber` | `--ks-amber` | `#F59E0B` | `#D4A85F` | `#B84A2D` | `#E5481F` | Reserved primary creation CTA (`accent`), Lock state, Playhead |
| `amber-hover` | `--ks-amber-hover` | `#FBBF24` | `#E0B975` | `#9C3B21` | `#C93B16` | Reserved `accent` CTA hover fill |
| `amber-ink` | `--ks-amber-ink` | `#09090B` | `#0E0C0A` | `#FCF9F4` | `#FFFFFF` | High-contrast ink on `amber` fill |
| `amber-soft` | `--ks-amber-soft` | `rgba(245,158,11,0.12)` | `rgba(212,168,95,0.14)` | `rgba(184,74,45,0.10)` | `rgba(229,72,31,0.10)` | Active pill tint, badge fill, subtle highlight |
| `info` | `--ks-info` | `#3B82F6` | `#5B8DEF` | `#2563EB` | `#2563EB` | Active job progress & informational status |
| `success` | `--ks-success` | `#10B981` | `#2EA67A` | `#0D7A55` | `#059669` | Ready state, verified connection |
| `error` | `--ks-error` | `#EF4444` | `#E05A47` | `#C53030` | `#DC2626` | Error state, destructive action |

Additional surface utilities in `web/src/index.css`:
- `.ks-spotlight`: Theme-tuned dual radial ambient spotlight used on HomePage.
- `.ks-grain`: Subtle `0.025` opacity inline SVG `feTurbulence` film grain overlay (`pointer-events: none`).
- `.ks-shimmer`: Compositor-only `transform: translateX(...)` darkroom light-sweep animation (suppressed under `prefers-reduced-motion`).
- `.ks-film-stock`: `grayscale(100%) contrast(1.12) brightness(0.96)` monochrome silver-halide preview filter.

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
| `HomePage` Studio Rail | `228px` width | `w-[228px]` | Left navigation rail (`BrandLogo`, `+ 新建分镜`, nav items, 4-theme swatch strip) |
| `CreateProjectDialog` | `576px` max-width | `DialogContent className="max-w-xl"` | Story composer, 4 visual style cards, aspect ratio selector |
| `TopBar` | `48px` height | `h-12` | Studio header (back/title, 2-segment mode switcher, cast/batch/export, overflow `⋯`, inspector toggle) |
| `MonitorStage` Transport | `44px` height | `h-11` | Integrated Animatic scrubber, play/pause, shot counter & timecode |
| `FilmstripTrack` | `156px` height | `h-[156px]` | 35mm horizontal filmstrip timeline (`h-8` filter/progress strip + `w-[164px]` frames) |
| `DockedInspector` | `348px` width | `w-[348px]` | Persistent desktop right panel (`600ms` auto-save + `VersionCompare`); `<lg` falls back to `Sheet` |
| `SubToolbar` | `44px` height | `h-11` | ContactSheet filter, density zoom, reorder, add shot |
| `AnimaticRail` | `56px` height | `h-14` | Bottom transport bar in `grid` mode (`Space`, scrub, subtitle, audio) |
| `CastDrawer` | `440px` width | `SheetContent size="md"` (`w-[440px]`) | Project `stylePrompt` + Character Bible |
| `CopilotDrawer` | `440px` width | `SheetContent size="md"` (`w-[440px]`) | Streamed AI director assistant + confirmation cards |
| `SettingsDrawer` | `560px` width | `SheetContent size="lg"` (`w-[560px]`) | 4 independent capability tabs (`Text`, `Image`, `Video`, `TTS`) |
| `ExportModal` | `600px` max-width | `DialogContent className="max-w-[600px]"` | Track ① MP4 render + Track ② NLE ZIP pack |

### Studio Console & Contact Sheet Proportions
- **HomePage Gallery**: `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6` edge-to-edge `16:9` cards with bottom-left `aspectRatio · N 镜` glass badge and single-line title + relative time.
- **MonitorStage Viewport**: Viewport-constrained (`flex-1 min-h-0`) cinema monitor respecting project aspect ratio without vertical overflow, with bottom-center glass action dock and optical `DirectorGuidesOverlay`.
- **ContactSheet (`grid` mode)**: `20px` (`p-5`) padding; `16px` (`gap-4`) at `3`–`4` columns, `12px` (`gap-3`) at `5`–`6` columns.
- **ShotCard body padding**: `12px` (`p-3`); artwork ratio **≥ 65%** of card area matching project aspect ratio (`16:9`, `9:16`, `1:1`, `4:3`). At `5`–`6` columns, secondary summary copy collapses smoothly while **never hiding the artwork thumbnail or `S01` badge**.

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

### Control Craft (`Sheet`, `Slider`, `CommandPalette`, `Skeleton`)
- **`SheetContent`**: Prevents initial auto-focus on header buttons (`onOpenAutoFocus` prevents child focus and focuses the sheet container) so header tooltips never pop open involuntarily when opening a drawer.
- **`Slider`**: Sleek `h-1` track with `size-3` circular thumb growing to `size-3.5` on hover/active with crisp amber ring.
- **`CommandPalette` (`web/src/components/CommandPalette.tsx`)**: `cmdk` + Radix `Dialog` (`z-modal`) grouping `快速操作`, `配色主题` (`theme:obsidian`, `theme:velvet`, `theme:archival`, `theme:industrial`), `导演暗房彩蛋` (`clapper`, `director-guides`, `film-stock`), `分镜镜头`, and `角色圣经` with `Kbd` hints and `12px` floor.
- **Content-Mirrored Skeleton Primitives (`web/src/components/ui/Skeleton.tsx`)**: Exports `Skeleton`, `ProjectCardSkeleton` (16:9 HomePage card), `ShotCardSkeleton` (ShotCard aspect + editorial body), and `StudioSkeleton` (TopBar `h-12` + SubToolbar `h-11` + 6-card ContactSheet + floating AnimaticRail dock), all powered by `.ks-shimmer`.

### Filmmaker Easter Eggs (`studioStore.ts`, `ClapperOverlay.tsx`, `clapperAudio.ts`)
- **Production Clapper Slate (`triggerClapper`, `ClapperOverlay`, `playClapperSnap`)**: Synthesizes a 45ms wooden slate snap via Web Audio API and displays a `z-modal` diagonal amber/obsidian clapper hinge (`SCENE 01 · TAKE 0N · 24 FPS` + `sceneLabel` in `Geist Mono` `tabular-nums`), auto-closing at `750ms` and honoring `prefers-reduced-motion`.
- **Director Guides (`directorGuides`, `toggleDirectorGuides`)**: Toggles rule-of-thirds and `2.39:1` scope framing overlays across studio frames.
- **Film Stock Preview (`filmStockMode`, `toggleFilmStockMode`)**: Toggles `.ks-film-stock` (`grayscale(100%) contrast(1.12) brightness(0.96)`) monochrome silver-halide preview across storyboard media.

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
  - `/brand/komaslate-mark.png` + `/favicon.svg` (obsidian `#09090B` + amber `#F59E0B` + white `#F4F4F5` 2x2 storyboard clapper mark), rendered in both the `HomePage` Studio Rail (`size="md"`) and Studio `TopBar` (`size="sm"`) via `BrandLogo`.
  - Real cinema style reference thumbnails in `web/public/styles/` (`cinematic.jpg`, `anime.jpg`, `closeup.jpg`, `noir.jpg`) used inside `CreateProjectDialog`.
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

- `Space`: Play / pause Animatic transport (`MonitorStage` / `AnimaticRail`)
- `←` / `→`: Previous / next shot
- `R`: Retake keyframe for selected shot
- `L`: Toggle lock for selected shot
- `Cmd/Ctrl + K`: Toggle global `CommandPalette` (`⌘K`)
- `Cmd/Ctrl + J`: Toggle AI Director Copilot (`⌘J`)
- `Shift + G`: Toggle `directorGuides` overlay
- `Shift + C`: Trigger `ClapperOverlay` production slate
- `Esc`: Close active drawer / modal (handled natively by Radix Dialog)
