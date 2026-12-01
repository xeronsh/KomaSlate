import { Hono } from "hono";
import { z } from "zod";
import type { KomaDb } from "../db/index.js";
import type { MediaFacade } from "../media/contract.js";
import type { StudioActions } from "../jobs/actions.js";
import type { WsHub } from "../ws.js";

const CreateCharacterSchema = z.object({
  projectId: z.string().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  visualPrompt: z.string().max(2000).optional(),
  refImages: z.array(z.string()).optional(),
  voiceId: z.string().nullable().optional(),
  locked: z.boolean().optional(),
  seed: z.number().int().nullable().optional(),
});

const UpdateCharacterSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  visualPrompt: z.string().max(2000).optional(),
  refImages: z.array(z.string()).optional(),
  voiceId: z.string().nullable().optional(),
  locked: z.boolean().optional(),
  seed: z.number().int().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

export function createCharacterRoutes(deps: {
  db: KomaDb;
  media: MediaFacade;
  actions: StudioActions;
  wsHub: WsHub;
}): Hono {
  const app = new Hono();
  const { db, media, actions, wsHub } = deps;

  app.get("/projects/:projectId/characters", (c) => {
    const projectId = c.req.param("projectId");
    if (!db.getProject(projectId)) return c.json({ error: "Project not found" }, 404);
    return c.json(db.listCharacters(projectId));
  });

  const handleCreate = async (c: any, projectIdParam?: string) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateCharacterSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const projectId = projectIdParam ?? parsed.data.projectId;
    if (!projectId || !db.getProject(projectId)) {
      return c.json({ error: "Project not found" }, 404);
    }
    const character = db.createCharacter({ ...parsed.data, projectId });
    wsHub.broadcast(projectId, { type: "character:updated", projectId, character });
    return c.json(character, 201);
  };

  app.post("/projects/:projectId/characters", (c) => handleCreate(c, c.req.param("projectId")));
  app.post("/characters", (c) => handleCreate(c));

  app.patch("/characters/:id", async (c) => {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = UpdateCharacterSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const updated = db.updateCharacter(id, parsed.data);
    if (!updated) return c.json({ error: "Character not found" }, 404);
    wsHub.broadcast(updated.projectId, {
      type: "character:updated",
      projectId: updated.projectId,
      character: updated,
    });
    return c.json(updated);
  });

  app.delete("/characters/:id", (c) => {
    const id = c.req.param("id");
    const existing = db.getCharacter(id);
    if (!existing) return c.json({ error: "Character not found" }, 404);
    db.deleteCharacter(id);
    wsHub.broadcast(existing.projectId, {
      type: "character:deleted",
      projectId: existing.projectId,
      characterId: id,
    });
    return c.json({ ok: true });
  });

  app.post("/characters/:id/portrait", async (c) => {
    const id = c.req.param("id");
    if (!db.getCharacter(id)) return c.json({ error: "Character not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { note?: string };
    const job = actions.enqueueCharacterPortrait(id, typeof body?.note === "string" ? body.note : undefined);
    return c.json({ job }, 202);
  });

  app.post("/characters/:id/refs", async (c) => {
    const id = c.req.param("id");
    const existing = db.getCharacter(id);
    if (!existing) return c.json({ error: "Character not found" }, 404);

    const form = await c.req.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || !(file instanceof File)) {
      return c.json({ error: "Missing multipart file field 'file'" }, 400);
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const safeName = file.name ? file.name.replace(/[^a-zA-Z0-9._-]/g, "_") : `ref_${Date.now()}.png`;
    const asset = await media.store.saveBuffer(
      existing.projectId,
      "refs",
      `${existing.id}_${Date.now()}_${safeName}`,
      buf,
      file.type || "image/png",
    );

    const updated = db.updateCharacter(id, {
      refImages: [...existing.refImages, asset.relativePath],
    })!;
    wsHub.broadcast(updated.projectId, {
      type: "character:updated",
      projectId: updated.projectId,
      character: updated,
    });

    return c.json({ character: updated, asset }, 201);
  });

  app.delete("/characters/:id/refs", async (c) => {
    const id = c.req.param("id");
    const existing = db.getCharacter(id);
    if (!existing) return c.json({ error: "Character not found" }, 404);

    const body = (await c.req.json().catch(() => ({}))) as { path?: string };
    const targetPath = c.req.query("path") || body?.path;
    if (!targetPath) return c.json({ error: "Missing ref path" }, 400);

    const updated = db.updateCharacter(id, {
      refImages: existing.refImages.filter((p) => p !== targetPath),
    })!;
    wsHub.broadcast(updated.projectId, {
      type: "character:updated",
      projectId: updated.projectId,
      character: updated,
    });
    return c.json({ character: updated });
  });

  app.post("/characters/:id/lock", async (c) => {
    const id = c.req.param("id");
    const existing = db.getCharacter(id);
    if (!existing) return c.json({ error: "Character not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { locked?: boolean };
    const nextLocked = typeof body?.locked === "boolean" ? body.locked : !existing.locked;
    const updated = db.updateCharacter(id, { locked: nextLocked })!;
    wsHub.broadcast(updated.projectId, {
      type: "character:updated",
      projectId: updated.projectId,
      character: updated,
    });
    return c.json(updated);
  });

  return app;
}
