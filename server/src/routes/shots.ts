import { Hono } from "hono";
import { z } from "zod";
import type { KomaDb } from "../db/index.js";
import type { StudioActions } from "../jobs/actions.js";
import type { WsHub } from "../ws.js";

const CreateShotSchema = z.object({
  projectId: z.string().optional(),
  shotNumber: z.number().int().positive().optional(),
  title: z.string().max(200).optional(),
  sceneDescription: z.string().max(4000).optional(),
  dialogue: z.string().max(2000).optional(),
  visualPrompt: z.string().max(4000).optional(),
  videoPrompt: z.string().max(4000).optional(),
  cameraNote: z.string().max(500).optional(),
  durationSec: z.number().positive().max(60).optional(),
  characterIds: z.array(z.string()).optional(),
  locked: z.boolean().optional(),
  seed: z.number().int().nullable().optional(),
});

const UpdateShotSchema = z.object({
  shotNumber: z.number().int().positive().optional(),
  title: z.string().max(200).optional(),
  sceneDescription: z.string().max(4000).optional(),
  dialogue: z.string().max(2000).optional(),
  visualPrompt: z.string().max(4000).optional(),
  videoPrompt: z.string().max(4000).optional(),
  cameraNote: z.string().max(500).optional(),
  durationSec: z.number().positive().max(60).optional(),
  characterIds: z.array(z.string()).optional(),
  locked: z.boolean().optional(),
  stale: z.boolean().optional(),
  seed: z.number().int().nullable().optional(),
});

const ReorderSchema = z.object({
  shotIds: z.array(z.string()).optional(),
  orderedIds: z.array(z.string()).optional(),
});

export function createShotRoutes(deps: {
  db: KomaDb;
  actions: StudioActions;
  wsHub: WsHub;
}): Hono {
  const app = new Hono();
  const { db, actions, wsHub } = deps;

  app.get("/projects/:projectId/shots", (c) => {
    const projectId = c.req.param("projectId");
    if (!db.getProject(projectId)) return c.json({ error: "Project not found" }, 404);
    return c.json(db.listShots(projectId));
  });

  const handleCreate = async (c: any, projectIdParam?: string) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateShotSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const projectId = projectIdParam ?? parsed.data.projectId;
    if (!projectId || !db.getProject(projectId)) {
      return c.json({ error: "Project not found" }, 404);
    }
    const shot = db.createShot({ ...parsed.data, projectId });
    wsHub.broadcast(projectId, { type: "shot:updated", projectId, shot });
    return c.json(shot, 201);
  };

  app.post("/projects/:projectId/shots", (c) => handleCreate(c, c.req.param("projectId")));
  app.post("/shots", (c) => handleCreate(c));

  app.post("/projects/:projectId/shots/reorder", async (c) => {
    const projectId = c.req.param("projectId");
    if (!db.getProject(projectId)) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => null);
    const parsed = ReorderSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const ids = parsed.data.shotIds ?? parsed.data.orderedIds;
    if (!ids) return c.json({ error: "Missing shotIds" }, 400);
    const shots = db.reorderShots(projectId, ids);
    for (const s of shots) {
      wsHub.broadcast(projectId, { type: "shot:updated", projectId, shot: s });
    }
    return c.json(shots);
  });

  app.patch("/shots/:id", async (c) => {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateShotSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const updated = db.updateShot(id, parsed.data);
    if (!updated) return c.json({ error: "Shot not found" }, 404);
    wsHub.broadcast(updated.projectId, { type: "shot:updated", projectId: updated.projectId, shot: updated });
    return c.json(updated);
  });

  app.delete("/shots/:id", (c) => {
    const id = c.req.param("id");
    const existing = db.getShot(id);
    if (!existing) return c.json({ error: "Shot not found" }, 404);
    db.deleteShot(id);
    wsHub.broadcast(existing.projectId, {
      type: "shot:deleted",
      projectId: existing.projectId,
      shotId: id,
    });
    for (const s of db.listShots(existing.projectId)) {
      wsHub.broadcast(existing.projectId, { type: "shot:updated", projectId: existing.projectId, shot: s });
    }
    return c.json({ ok: true });
  });

  app.post("/shots/:id/keyframe", async (c) => {
    const id = c.req.param("id");
    if (!db.getShot(id)) return c.json({ error: "Shot not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { note?: string };
    const job = actions.enqueueShotKeyframe(id, typeof body?.note === "string" ? body.note : undefined);
    return c.json({ job }, 202);
  });

  app.post("/shots/:id/video", async (c) => {
    const id = c.req.param("id");
    if (!db.getShot(id)) return c.json({ error: "Shot not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { note?: string };
    const job = actions.enqueueShotVideo(id, typeof body?.note === "string" ? body.note : undefined);
    return c.json({ job }, 202);
  });

  app.post("/shots/:id/tts", (c) => {
    const id = c.req.param("id");
    const shot = db.getShot(id);
    if (!shot) return c.json({ error: "Shot not found" }, 404);
    if (!shot.dialogue.trim()) {
      return c.json({ error: "镜头台词为空，无法合成配音" }, 400);
    }
    const job = actions.enqueueShotTts(id);
    return c.json({ job }, 202);
  });

  app.post("/shots/:id/lock", async (c) => {
    const id = c.req.param("id");
    const existing = db.getShot(id);
    if (!existing) return c.json({ error: "Shot not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { locked?: boolean };
    const nextLocked = typeof body?.locked === "boolean" ? body.locked : !existing.locked;
    const updated = db.updateShot(id, { locked: nextLocked })!;
    wsHub.broadcast(updated.projectId, { type: "shot:updated", projectId: updated.projectId, shot: updated });
    return c.json(updated);
  });

  return app;
}
