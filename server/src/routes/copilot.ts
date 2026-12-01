import { Hono } from "hono";
import { z } from "zod";
import type { KomaDb } from "../db/index.js";
import type { CopilotService } from "../copilot/agent.js";

const ChatSchema = z.object({
  content: z.string().min(1).max(8000).optional(),
  message: z.string().min(1).max(8000).optional(),
});

const ConfirmSchema = z.object({
  approved: z.boolean(),
});

export function createCopilotRoutes(deps: { db: KomaDb; copilot: CopilotService }): Hono {
  const app = new Hono();
  const { db, copilot } = deps;

  app.get("/copilot/:projectId/messages", (c) => {
    const projectId = c.req.param("projectId");
    if (!db.getProject(projectId)) return c.json({ error: "Project not found" }, 404);
    return c.json(db.listChatMessages(projectId));
  });

  app.post("/copilot/:projectId/chat", async (c) => {
    const projectId = c.req.param("projectId");
    if (!db.getProject(projectId)) return c.json({ error: "Project not found" }, 404);
    const body = await c.req.json().catch(() => null);
    const parsed = ChatSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const text = (parsed.data.content ?? parsed.data.message ?? "").trim();
    if (!text) return c.json({ error: "Empty chat content" }, 400);

    const messages = await copilot.chat(projectId, text);
    return c.json({ messages });
  });

  app.post("/copilot/confirm/:id", async (c) => {
    const id = c.req.param("id");
    const body = await c.req.json().catch(() => null);
    const parsed = ConfirmSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: parsed.error.flatten() }, 400);
    }
    const message = await copilot.resolveConfirmation(id, parsed.data.approved);
    if (!message) return c.json({ error: "Confirmation not found" }, 404);
    return c.json({ message });
  });

  return app;
}
