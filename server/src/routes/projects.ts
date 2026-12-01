import { Hono } from "hono";
import { z } from "zod";
import type { EntityType } from "@komaslate/shared";
import type { KomaDb } from "../db/index.js";
import type { MediaFacade } from "../media/contract.js";
import type { StudioActions } from "../jobs/actions.js";
import type { JobQueue } from "../jobs/queue.js";
import type { WsHub } from "../ws.js";

const AspectRatioSchema = z.enum(["16:9", "9:16", "1:1", "4:3"]);

const CreateProjectSchema = z.object({
  title: z.string().min(1).max(200),
  logline: z.string().max(4000).optional(),
  aspectRatio: AspectRatioSchema.optional(),
  stylePrompt: z.string().max(2000).optional(),
});

const UpdateProjectSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  logline: z.string().max(4000).optional(),
  outline: z.string().nullable().optional(),
  aspectRatio: AspectRatioSchema.optional(),
  stylePrompt: z.string().max(2000).optional(),
});

const BatchSchema = z.object({
  kind: z.enum(["portraits", "keyframes", "videos", "tts"]),
});

const RenderSchema = z.object({
  includeAudio: z.boolean().optional(),
  burnSubtitles: z.boolean().optional(),
  bgmPath: z.string().nullable().optional(),
});

const ExportSchema = z.object({
  includeMedia: z.boolean().optional(),
});

const ContactSheetSchema = z.object({
  layout: z.enum(["2x2", "2x3", "3x3"]).optional(),
  shotIds: z.array(z.string()).optional(),
  note: z.string().max(1000).optional(),
});

const MultiShotVideoSchema = z.object({
  shotIds: z.array(z.string()).min(2).max(6),
  durationSec: z.number().min(3).max(20).optional(),
  note: z.string().max(1000).optional(),
  useContactSheetRef: z.boolean().optional(),
});

export function createProjectRoutes(deps: {
  db: KomaDb;
  media: MediaFacade;
  actions: StudioActions;
  queue: JobQueue;
  wsHub: WsHub;
}): Hono {
  const app = new Hono();
  const { db, media, actions, queue, wsHub } = deps;

  app.get("/projects", (c) => {
    return c.json(db.listProjects());
  });

  app.post("/projects", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateProjectSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const project = db.createProject(parsed.data);
    return c.json(project, 201);
  });

  app.get("/projects/:id", (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const characters = db.listCharacters(id);
    const shots = db.listShots(id);
    const jobs = db.listProjectJobs(id);
    return c.json({ project, characters, shots, jobs });
  });

  app.patch("/projects/:id", async (c) => {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateProjectSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const updated = db.updateProject(id, parsed.data);
    if (!updated) return c.json({ error: "Project not found" }, 404);
    wsHub.broadcast(id, { type: "project:updated", projectId: id, project: updated });
    return c.json(updated);
  });

  app.delete("/projects/:id", async (c) => {
    const id = c.req.param("id");
    const ok = db.deleteProject(id);
    if (!ok) return c.json({ error: "Project not found" }, 404);
    await media.store.deleteProjectAssets(id).catch(() => {});
    return c.json({ ok: true });
  });

  app.post("/projects/:id/plan", async (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { prompt?: string };
    const job = actions.enqueuePlan(id, typeof body?.prompt === "string" ? body.prompt : undefined);
    return c.json({ job }, 202);
  });

  app.post("/projects/:id/batch", async (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => null);
    const parsed = BatchSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const job = actions.enqueueBatch(id, parsed.data.kind);
    return c.json({ job }, 202);
  });

  app.post("/projects/:id/contact-sheet", async (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => ({}));
    const parsed = ContactSheetSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    try {
      const job = actions.enqueueContactSheet(id, parsed.data);
      return c.json({ job }, 202);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/projects/:id/multi-shot-video", async (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => null);
    const parsed = MultiShotVideoSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    try {
      const job = actions.enqueueMultiShotVideo(id, parsed.data);
      return c.json({ job }, 202);
    } catch (err) {
      return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
    }
  });

  app.post("/projects/:id/render", async (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => ({}));
    const parsed = RenderSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const job = actions.enqueueRenderVideo(id, parsed.data);
    return c.json({ job }, 202);
  });

  app.post("/projects/:id/export", async (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => ({}));
    const parsed = ExportSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const result = await actions.exportEditorialPack(id, parsed.data);
    return c.json(result);
  });

  app.get("/projects/:id/versions", (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    const entityType = c.req.query("entityType") as EntityType | undefined;
    const entityId = c.req.query("entityId");
    return c.json(db.listProjectVersions(id, entityType, entityId));
  });

  app.get("/projects/:id/jobs", (c) => {
    const id = c.req.param("id");
    const project = db.getProject(id);
    if (!project) return c.json({ error: "Project not found" }, 404);
    return c.json(db.listProjectJobs(id));
  });

  app.post("/jobs/:id/cancel", (c) => {
    const id = c.req.param("id");
    const job = queue.cancel(id);
    if (!job) return c.json({ error: "Job not found" }, 404);
    return c.json({ job });
  });

  app.post("/versions/:id/restore", (c) => {
    const id = c.req.param("id");
    const result = db.restoreVersion(id);
    if (!result) return c.json({ error: "Version not found" }, 404);

    if (result.project) {
      wsHub.broadcast(result.project.id, {
        type: "project:updated",
        projectId: result.project.id,
        project: result.project,
      });
    }
    if (result.character) {
      wsHub.broadcast(result.character.projectId, {
        type: "character:updated",
        projectId: result.character.projectId,
        character: result.character,
      });
    }
    if (result.shot) {
      wsHub.broadcast(result.shot.projectId, {
        type: "shot:updated",
        projectId: result.shot.projectId,
        shot: result.shot,
      });
    }
    for (const s of result.staleShots ?? []) {
      wsHub.broadcast(s.projectId, {
        type: "shot:updated",
        projectId: s.projectId,
        shot: s,
      });
    }

    return c.json(result);
  });

  return app;
}
