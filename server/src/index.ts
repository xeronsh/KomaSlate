import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { KomaDb } from "./db/index.js";
import { createApp } from "./app.js";
import { createMediaFacade } from "./media/index.js";

const PORT = Number.parseInt(process.env.PORT || "18765", 10);
const HOST = process.env.HOST || "0.0.0.0";
const DATA_DIR = resolve(process.env.DATA_DIR || "./data");
const DB_PATH = resolve(DATA_DIR, "komaslate.db");

const db = new KomaDb(DB_PATH);
const staleJobs = db.failStaleJobs();
if (staleJobs > 0) {
  console.log(`[KomaSlate] Marked ${staleJobs} interrupted job(s) as failed on startup`);
}
const media = createMediaFacade(DATA_DIR);
const { app, wsHub, queue, injectWebSocket } = createApp({ db, media });

const server = serve(
  {
    fetch: app.fetch,
    port: PORT,
    hostname: HOST,
  },
  (info) => {
    console.log(`[KomaSlate] Server listening on http://${HOST}:${info.port} (dataDir=${DATA_DIR})`);
  },
);

injectWebSocket(server);

let shuttingDown = false;
function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[KomaSlate] Received ${signal}, shutting down...`);
  queue.cancelAll();
  wsHub.closeAll();
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => {
    db.close();
    process.exit(0);
  }, 5000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
