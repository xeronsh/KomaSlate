import { Hono } from "hono";
import { z } from "zod";
import type { ProviderCapability, ProviderConfig } from "@komaslate/shared";
import { isMaskedApiKey, type KomaDb } from "../db/index.js";
import type { MediaFacade } from "../media/contract.js";

const CapabilitySchema = z.enum(["text", "image", "video", "tts"]);

const CapabilityPatchSchema = z.object({
  presetId: z.string().optional(),
  providerName: z.string().optional(),
  baseUrl: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  dryRun: z.boolean().optional(),
  extra: z.record(z.unknown()).optional(),
});

const TestConnectionSchema = z.object({
  capability: CapabilitySchema,
  config: CapabilityPatchSchema.optional(),
});

export function createSettingsRoutes(deps: { db: KomaDb; media: MediaFacade }): Hono {
  const app = new Hono();
  const { db, media } = deps;

  app.get("/settings", (c) => {
    return c.json(db.getSettings(true));
  });

  app.put("/settings", async (c) => {
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return c.json({ error: "Invalid settings payload" }, 400);
    }

    // Support single capability payload `{ capability: "tts", ... }` or full/partial ProviderSettings `{ text: ..., tts: ... }`
    if ("capability" in body) {
      const capParsed = CapabilitySchema.safeParse(body.capability);
      const patchParsed = CapabilityPatchSchema.safeParse(body);
      if (!capParsed.success || !patchParsed.success) {
        return c.json({ error: "Invalid capability settings payload" }, 400);
      }
      db.updateCapabilityConfig(capParsed.data, patchParsed.data);
      return c.json(db.getSettings(true));
    }

    const patch: Partial<Record<ProviderCapability, z.infer<typeof CapabilityPatchSchema>>> = {};
    for (const cap of ["text", "image", "video", "tts"] as const) {
      if (body[cap] !== undefined) {
        const parsed = CapabilityPatchSchema.safeParse(body[cap]);
        if (!parsed.success) {
          return c.json({ error: `Invalid ${cap} config`, details: parsed.error.flatten() }, 400);
        }
        patch[cap] = parsed.data;
      }
    }

    return c.json(db.updateSettings(patch));
  });

  app.post("/settings/test", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = TestConnectionSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }

    const { capability, config: override } = parsed.data;
    const stored = db.getCapabilityConfig(capability, false);

    let effectiveApiKey = stored.apiKey;
    if (override?.apiKey !== undefined) {
      if (override.apiKey === "") {
        effectiveApiKey = "";
      } else if (!isMaskedApiKey(override.apiKey)) {
        effectiveApiKey = override.apiKey.trim();
      }
    }

    const effective: ProviderConfig = {
      ...stored,
      ...(override ?? {}),
      capability,
      apiKey: effectiveApiKey,
    };

    if (capability === "text") {
      return c.json(await media.text.testConnection(effective, c.req.raw.signal));
    }
    if (capability === "image") {
      return c.json(await media.image.testConnection(effective, c.req.raw.signal));
    }
    if (capability === "video") {
      return c.json(await media.video.testConnection(effective, c.req.raw.signal));
    }
    return c.json(await media.tts.testConnection(effective, c.req.raw.signal));
  });

  return app;
}
