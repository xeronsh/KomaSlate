# AGENTS.md

KomaSlate v2 开发者规范与架构边界。

## 架构总览

单进程 TypeScript Monorepo（`pnpm-workspace.yaml`）：

- **`packages/shared`**（`@komaslate/shared`）：跨端唯一类型真相与服务商预设（`src/types.ts`、`src/presets.ts`）。修改契约后必须重新构建 `@komaslate/shared` 再运行全仓 `typecheck`。
- **`server`**（`@komaslate/server`）：唯一运行时（Node 22 + Hono + `@hono/node-ws` + `better-sqlite3` + `@earendil-works/pi-agent-core` + `fflate` + `ffmpeg`）：
  - `server/src/db/`：单文件 SQLite WAL（`$DATA_DIR/komaslate.db`，schema 在 `server/src/db/schema.sql`）。
  - `server/src/jobs/`：进程内任务队列与执行动作（`plan`、角色定妆照、首帧、视频、独立 TTS、批处理、MP4 合成、FCPXML 导出）。
  - `server/src/media/`：`MediaFacade` 契约实现，包含 `LocalMediaStore`（含路径穿越防护与 SSRF 安全下载）、`LocalFfmpegService`、`LocalEditorialPackService`（FCPXML v1.9）以及 `providers/{text,image,video,tts}`。
  - `server/src/copilot/`：基于 `pi-agent-core` 的受控助手。
  - `server/src/routes/`：REST API（`/api/*`）、WebSocket（`/ws/projects/:id`）、支持 HTTP Range 的 `/media/*` 与生产态 `web/dist` SPA 托管。
- **`web`**（`@komaslate/web`）：React 19 + Vite + Tailwind + Zustand + TanStack Query 的 Cinema Darkroom 工作台（设计规范见 [DESIGN.md](DESIGN.md)）。

## 不可协商的工程边界

1. **Node 22 单运行时**：核心服务、队列、媒体打包与前端托管全部运行在单个 Node 22 进程内（`better-sqlite3` 预编译原生模块依赖 Node 22 ABI）。核心链路禁止引入 Python sidecar 或 `tsx` 运行时依赖。
2. **单 SQLite WAL 真相源**：数据库是唯一真相源；`WsHub` 仅用于实时增量通知，不得把 WebSocket 当作状态存储。
3. **四能力 `dryRun` 严格隔离**：`text`、`image`、`video`、`tts` 各自读取自己的 `ProviderConfig.dryRun`。任一能力的真实/模拟切换绝不能影响其他能力；未配置密钥时默认 `dryRun = true`。
4. **非破坏性版本与锁镜保护**：
   - 任何带 `locked = true` 的角色或镜头在重新执行 `plan` 或批处理时必须原地保留，并连带保留被锁镜头所引用的角色。
   - 每次生成或定向重拍必须使用带 `ctx.jobId` 等唯一标识的文件名，不得覆盖历史版本文件，确保 `versions` 快照、A/B 对比与回退完整有效。
5. **Copilot 写操作人工确认**：只读工具可直接返回；任何修改台本或触发媒体生成的工具必须写入 `pending` 态 `ToolConfirmation` 至 `chat_messages` 表，仅在前端经 `/api/copilot/confirm/:id` 显式批准后执行。
6. **API Key 脱敏**：`GET /api/settings` 与 `PUT /api/settings` 响应必须始终返回脱敏后的 `apiKey`，禁止回传明文密钥。
7. **可选 `helpers/face_lock.py`**：仅作为独立 CLI 供用户按需手动调用（InsightFace 余弦相似度比对），与 `server` 启动和构建完全解耦。

## 常用开发与验证命令

```bash
pnpm install
pnpm dev          # 并行启动 server (tsx watch :18765) 与 web (vite :5173)
pnpm typecheck    # 构建 shared 并全仓 tsc --noEmit
pnpm build        # 构建 shared -> server -> web
pnpm test         # 运行 server 与 web Vitest 测试套件
pnpm start        # 以生产态运行 node server/dist/index.js
```

## 易错点

- `server/src/db/index.ts` 启动时会查找 `schema.sql`；打包精简镜像时须确保 `server/dist/db/schema.sql`（或 `server/src/db/schema.sql`）随 `dist` 一同拷贝。
- `web/src/lib/shortcuts.ts` 要求所有单键/传输快捷键在焦点位于 `input`、`textarea`、`select` 或 `contenteditable` 时自动让步。
- 请勿提交 `data/`、`.env`、`*.db*` 或临时验证产物。
