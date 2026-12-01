# KomaSlate v2

**本地优先、非破坏性的开源 AI 分镜与短片工作台**  
*Local-first, non-destructive AI storyboarding & animatic studio*

KomaSlate v2 将整套工作台收拢为 **Web SPA + 单进程 Node 22 运行时（Hono + SQLite WAL + FFmpeg）**：打开即进入高对比暗房印样画布（Cinema Darkroom Contact Sheet），支持零成本 Dry-Run 全链路跑通、按能力独立配置模型、单镜定向重拍与 A/B 拉杆对比、锁镜保护重规划，以及直出配音字幕成片 MP4 或导出标准 **FCPXML v1.9** 剪辑工程包。

## 核心特性

- **Cinema Darkroom Contact Sheet**：≥85% 视口聚焦分镜印样画布，支持 3–6 列密度缩放、拖拽重排、锁镜（`LOCKED`）与上游角色变更 `stale` 提示，提供暗色（默认）与亮色双主题。
- **Animatic 实时试片条**：画布底部内联播放条，支持 `Space` 播放/暂停、`←`/`→` 切镜、TTS 干声播放与实时字幕叠加，直接基于当前关键帧与配音预演整片节奏。
- **单镜定向重拍（Surgical Retake）& A/B Wipe Compare**：携带导演批注仅重绘单镜首帧或重生成单镜视频；每次生成独立落盘并记录版本快照，支持左右拖拽拉杆（A/B Wipe）对比并一键回退。
- **独立 TTS 配音 & 双轨交付**：可先于视频单独为镜头合成配音并自动对齐时长；一键由 FFmpeg 合成带配音/烧录字幕/BGM 的成片 MP4，或导出包含 `timeline.fcpxml`（`version="1.9"`，`100/2400s` 帧基准）、`subtitles.srt`、`manifest.json` 与按镜号编号素材的非编剪辑包 ZIP。
- **四能力严格隔离与零成本 Dry-Run**：`Text`、`Image`、`Video`、`TTS` 四项能力在设置中各自独立配置预设、端点、密钥与 `dryRun` 开关；未配置密钥时默认开启 `dryRun`，可零成本完整跑通策划、生图、配音、视频、粗剪与 FCPXML 导出。
- **受控工作台助手（`⌘K`）**：基于 `@earendil-works/pi-agent-core`，只读查询即时执行，改词/生图/重规划等写操作强制落库 `ToolConfirmation` 卡片等待人工确认。

## 架构

```text
web/ (React 19 + Vite + Zustand + TanStack Query + Radix UI + Geist / Instrument Serif + @phosphor-icons/react)
  │
  │  HTTP /api/* · WebSocket /ws/projects/:id · Range /media/*
  ▼
server/ (Single-Runtime Node 22 · Hono + JobQueue + pi-agent-core)
  ├── db/      ──▶ SQLite WAL ($DATA_DIR/komaslate.db)
  ├── media/   ──▶ LocalMediaStore · FFmpeg · FCPXML v1.9 · Text/Image/Video/TTS Adapters
  └── static   ──▶ Production builds serve web/dist directly on :18765
```

前端视觉规范见 [`DESIGN.md`](DESIGN.md)：本地捆绑 `Geist` / `Geist Mono` / `Instrument Serif` 字体、统一 `@phosphor-icons/react` 语义图标体系与定制品牌标识（[`web/public/brand/komaslate-mark.png`](web/public/brand/komaslate-mark.png) 与 [`web/public/favicon.svg`](web/public/favicon.svg)），并强制零 Emoji 契约。共享契约与服务商预设统一定义在 [`packages/shared/`](packages/shared/src/index.ts)；可选的人脸余弦相似度脚本 [`helpers/face_lock.py`](helpers/face_lock.py) 与核心运行时完全解耦。

## 快速开始

环境要求：Node.js `22+`、`pnpm`、`ffmpeg`（含 `ffprobe`）。

### 1. 本地开发（前后端热更新）

```bash
pnpm install
pnpm dev
```

- Web 工作台：`http://127.0.0.1:5173`（Vite 代理 `/api`、`/ws`、`/media` 至 `:18765`）
- Server API：`http://127.0.0.1:18765`

### 2. 单进程生产运行

```bash
pnpm build
pnpm start
```

构建产物由 `server/dist/index.js` 统一托管前端 `web/dist` 与全部接口，访问 `http://127.0.0.1:18765`。常用环境变量见 [`.env.example`](.env.example)（`PORT=18765`、`DATA_DIR=./data`）。

### 3. Docker Compose 一键部署

```bash
docker compose up -d
```

服务暴露端口 `18765:18765`，数据库与媒体资产持久化在命名卷 `komaslate_data:/app/data`。

## 验证命令

```bash
pnpm typecheck
pnpm build
pnpm test
```

## License

MIT — 第三方声明见 [NOTICE](NOTICE)。
