# KomaSlate — Cinema Darkroom + Sharp Tool Craft (`DESIGN.md`)

Single source of truth for KomaSlate v2 visual system, layout hierarchy, and interaction craft.

## 1. Design Philosophy

- **Cinema Darkroom + Sharp Tool Craft**: Low-luminance darkroom neutral canvas lets storyboard frames carry 100% of the visual chroma. Zero glassmorphism, zero neon node wires, zero decorative gradients or comic clutter.
- **Contact-Sheet First**: The Contact Sheet occupies **≥ 85%** of the studio viewport by default. Every secondary workflow (Shot Inspector, Character Bible, Copilot, Settings) lives in crisp slide-over drawers or focused modals.
- **Creator-Native Language**: Primary UI copy is concise Chinese. Internal engine concepts (`SQLite`, `pi-agent-core`, `BYOK`) never leak into creator chrome.

## 2. Color Tokens (CSS Custom Properties)

| Token | Dark (`:root`, default) | Light (`[data-theme="light"]`) | Semantic Role |
| --- | --- | --- | --- |
| `--ks-ground` | `#0B0C0E` | `#FAFAFA` | App canvas background |
| `--ks-surface` | `#121418` | `#FFFFFF` | Cards, TopBar, Drawers |
| `--ks-sunken` | `#1A1D23` | `#F3F4F6` | Inputs, wells, preview frames |
| `--ks-hairline` | `#262A33` | `#E5E7EB` | 1px crisp structural borders |
| `--ks-ink` | `#F3F4F6` | `#111827` | Primary text & active icons |
| `--ks-muted` | `#9CA3AF` | `#6B7280` | Secondary metadata & labels |
| `--ks-amber` | `#F59E0B` | `#D97706` | Primary CTA, Lock state, Playhead |
| `--ks-amber-ink` | `#0B0C0E` | `#FFFFFF` | Text on amber fill |
| `--ks-info` | `#3B82F6` | `#2563EB` | Active job progress & info |
| `--ks-success` | `#10B981` | `#059669` | Ready / verified connection |
| `--ks-error` | `#EF4444` | `#DC2626` | Error / destructive action |

Theme preference persists in `localStorage` under `komaslate.theme` (`"dark"` | `"light"`).

## 3. Typography & Iconography

- **UI Sans**: `"Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif`
- **Monospace**: `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`
- **Tabular Figures**: All shot numbers (`S01`), durations (`3.0s`), timecodes (`00:01:24.0`), seeds, and progress percentages use `font-variant-numeric: tabular-nums`.
- **Icons**: `lucide-react` with uniform `strokeWidth={1.5}`.

## 4. Layout & Surface Rules

1. **Single 48px `TopBar`** (`h-12`): Home/back navigation, project title + aspect badge, live job progress pill, `角色圣经 (N)`, `批量生成` menu, `导出成片`, `助手 ⌘K`, `设置`, and theme toggle.
2. **Adaptive `ContactSheet`**:
   - Header strip: Density zoom slider (`3`–`6` columns), shot count & total duration timecode, reorder trigger / drag-and-drop handle, `+ 新增镜头`.
   - `ShotCard`: ≥ 65% artwork area matching project aspect ratio (`16:9`, `9:16`, `1:1`, `4:3`). Displays `S01` mono badge, duration, `[DRY-RUN]` / `VIDEO` badge, amber lock border/icon when `locked`, amber `stale` dot when upstream cast changed, cast mini-badges, and 2-line summary. At `5`–`6` columns, secondary text hides smoothly while **never hiding the thumbnail**.
3. **Inline `AnimaticRail`**: Bottom transport bar (`Space` play/pause, prev/next, scrub bar, subtitle overlay, audio playback via `HTMLAudioElement` or duration timer fallback, auto-scroll active `ShotCard`).
4. **Slide-Over Drawers & Modals**:
   - `InspectorDrawer`: Shot prompt/dialogue/duration/seed/cast editor + inline `生成首帧` / `合成配音` / `生成视频` / `锁镜` + `VersionCompare` A/B drag-wipe slider & 1-click restore.
   - `CastDrawer`: Project `stylePrompt` + Character Bible (`refImages` upload slots, `visualPrompt`, `voiceId`, lock, portrait retake & version restore).
   - `CopilotDrawer` (`⌘K`): Streamed assistant + persisted Approve/Reject confirmation cards.
   - `SettingsDrawer`: 4 independent tabs (`文本 Text`, `图像 Image`, `视频 Video`, `配音 TTS`), presets from `@komaslate/shared`, independent `Dry-Run 模拟模式` toggle, `测试连接` with latency.
   - `ExportModal`: Track ① MP4 合成成片 (voiceover/subtitles/BGM + preview/download); Track ② 非编剪辑包 ZIP (`FCPXML v1.9 + SRT + 按镜编号资产`).

## 5. Keyboard Shortcuts (Studio)

All single-key and navigation shortcuts are **strictly ignored** when focus is inside `input`, `textarea`, `select`, or `[contenteditable]`.

- `Space`: Play / pause Animatic on Contact Sheet
- `←` / `→`: Previous / next shot
- `R`: Retake keyframe for selected shot
- `L`: Toggle lock for selected shot
- `Cmd/Ctrl + K`: Toggle Copilot drawer
- `Esc`: Close active drawer / modal
