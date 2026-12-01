import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { createNodeWebSocket } from "@hono/node-ws";
import type { KomaDb } from "./db/index.js";
import type { MediaFacade } from "./media/contract.js";
import { WsHub } from "./ws.js";
import { JobQueue } from "./jobs/queue.js";
import { StudioActions } from "./jobs/actions.js";
import { CopilotService } from "./copilot/agent.js";
import { createProjectRoutes } from "./routes/projects.js";
import { createCharacterRoutes } from "./routes/characters.js";
import { createShotRoutes } from "./routes/shots.js";
import { createCopilotRoutes } from "./routes/copilot.js";
import { createSettingsRoutes } from "./routes/settings.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const MIME_MAP: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".zip": "application/zip",
  ".srt": "text/plain; charset=utf-8",
  ".fcpxml": "application/xml; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

function guessMime(filePath: string): string {
  return MIME_MAP[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

function safeResolveUnder(rootDir: string, relPath: string): string | null {
  if (!relPath || relPath.includes("\0") || relPath.includes("\\")) return null;
  const cleanRel = relPath.replace(/^\/+/, "");
  if (!cleanRel) return null;
  if (cleanRel.split("/").some((seg) => seg === "..")) return null;

  const rootResolved = resolve(rootDir);
  const candidate = resolve(rootResolved, cleanRel);
  if (candidate !== rootResolved && !candidate.startsWith(rootResolved + sep)) {
    return null;
  }

  if (!existsSync(candidate)) return null;
  try {
    const rootReal = realpathSync(rootResolved);
    const targetReal = realpathSync(candidate);
    if (targetReal !== rootReal && !targetReal.startsWith(rootReal + sep)) {
      return null;
    }
    return targetReal;
  } catch {
    return null;
  }
}

function serveFileWithRange(req: Request, filePath: string, cacheControl?: string): Response {
  const stat = statSync(filePath);
  if (!stat.isFile()) {
    return new Response("Not Found", { status: 404 });
  }

  const size = stat.size;
  const mime = guessMime(filePath);
  const headers = new Headers({
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
  });
  if (cacheControl) {
    headers.set("Cache-Control", cacheControl);
  }

  const rangeHeader = req.headers.get("range");
  if (rangeHeader && rangeHeader.startsWith("bytes=")) {
    const [startStr, endStr] = rangeHeader.slice(6).split("-");
    const start = startStr ? Number.parseInt(startStr, 10) : 0;
    const end = endStr ? Math.min(size - 1, Number.parseInt(endStr, 10)) : size - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= size || end < start) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }

    const chunkSize = end - start + 1;
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(chunkSize));

    const stream = createReadStream(filePath, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers,
    });
  }

  headers.set("Content-Length", String(size));
  const stream = createReadStream(filePath);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers,
  });
}

export interface CreateAppOptions {
  db: KomaDb;
  media: MediaFacade;
  webDistDir?: string;
}

export interface AppRuntime {
  app: Hono;
  wsHub: WsHub;
  queue: JobQueue;
  actions: StudioActions;
  copilot: CopilotService;
  injectWebSocket: ReturnType<typeof createNodeWebSocket>["injectWebSocket"];
}

export function createApp(options: CreateAppOptions): AppRuntime {
  const { db, media } = options;
  const app = new Hono();
  const { upgradeWebSocket, injectWebSocket } = createNodeWebSocket({ app });

  const wsHub = new WsHub();
  const queue = new JobQueue(db, wsHub);
  const actions = new StudioActions(db, media, queue, wsHub);
  const copilot = new CopilotService(db, actions, wsHub);

  app.onError((err, c) => {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return c.json({ error: message }, 500);
  });

  // Health & Media GC
  app.get("/api/health", async (c) => {
    let dbOk = false;
    try {
      db.sqlite.prepare("SELECT 1").get();
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const ffmpeg = await media.ffmpeg.checkAvailable().catch((err) => ({
      available: false,
      error: err instanceof Error ? err.message : String(err),
    }));
    return c.json({ ok: dbOk, ffmpeg, db: dbOk });
  });

  app.post("/api/media/sweep", async (c) => {
    const refs = db.getAllReferencedMediaPaths();
    const deleted = await media.store.sweepOrphanMedia(refs);
    return c.json({ deleted, referencedCount: refs.size });
  });

  // API sub-routers
  const api = new Hono();
  api.route("/", createProjectRoutes({ db, media, actions, queue, wsHub }));
  api.route("/", createCharacterRoutes({ db, media, actions, wsHub }));
  api.route("/", createShotRoutes({ db, actions, wsHub }));
  api.route("/", createCopilotRoutes({ db, copilot }));
  api.route("/", createSettingsRoutes({ db, media }));
  app.route("/api", api);

  // WebSocket routes
  app.get(
    "/ws/projects/:id",
    upgradeWebSocket((c) => {
      const projectId = c.req.param("id") ?? "*";
      let unsubscribe: (() => void) | null = null;
      return {
        onOpen(_evt, ws) {
          unsubscribe = wsHub.subscribe(projectId, ws);
        },
        onClose() {
          unsubscribe?.();
          unsubscribe = null;
        },
        onError() {
          unsubscribe?.();
          unsubscribe = null;
        },
      };
    }),
  );

  app.get(
    "/ws",
    upgradeWebSocket((c) => {
      const projectId = c.req.query("projectId") || "*";
      let unsubscribe: (() => void) | null = null;
      return {
        onOpen(_evt, ws) {
          unsubscribe = wsHub.subscribe(projectId, ws);
        },
        onClose() {
          unsubscribe?.();
          unsubscribe = null;
        },
        onError() {
          unsubscribe?.();
          unsubscribe = null;
        },
      };
    }),
  );

  // Generated media serving with path-traversal guard + HTTP Range
  app.get("/media/*", (c) => {
    let relPath = "";
    try {
      relPath = decodeURIComponent(c.req.path.replace(/^\/media\/?/, ""));
    } catch {
      return c.json({ error: "Invalid path encoding" }, 400);
    }

    const rootDir = media.store.getRootDir();
    const resolved = safeResolveUnder(rootDir, relPath);
    if (!resolved) {
      return c.json({ error: "Media not found" }, 404);
    }

    const isRefUpload = relPath.includes("/refs/");
    const cacheControl = isRefUpload ? "public, max-age=86400" : "public, max-age=31536000, immutable";
    return serveFileWithRange(c.req.raw, resolved, cacheControl);
  });

  // Serve built web/dist static assets + SPA fallback if present
  const webDistDir =
    options.webDistDir ??
    [
      resolve(__dirname, "../../web/dist"),
      resolve(__dirname, "../../../web/dist"),
      resolve(process.cwd(), "web/dist"),
      resolve(process.cwd(), "../web/dist"),
    ].find((p) => existsSync(join(p, "index.html")));

  if (webDistDir && existsSync(join(webDistDir, "index.html"))) {
    const indexHtml = readFileSync(join(webDistDir, "index.html"), "utf8");
    app.get("*", (c) => {
      if (c.req.path.startsWith("/api/") || c.req.path.startsWith("/ws") || c.req.path.startsWith("/media/")) {
        return c.json({ error: "Not Found" }, 404);
      }
      let rel = c.req.path.replace(/^\/+/, "");
      try {
        rel = decodeURIComponent(rel);
      } catch {
        rel = "";
      }
      if (rel) {
        const staticTarget = safeResolveUnder(webDistDir, rel);
        if (staticTarget && statSync(staticTarget).isFile()) {
          const isHashed = rel.startsWith("assets/");
          return serveFileWithRange(
            c.req.raw,
            staticTarget,
            isHashed ? "public, max-age=31536000, immutable" : "public, max-age=300",
          );
        }
      }
      return c.html(indexHtml);
    });
  }

  return { app, wsHub, queue, actions, copilot, injectWebSocket };
}
