import type { WSContext } from "hono/ws";
import type { WsEvent } from "@komaslate/shared";

export class WsHub {
  private readonly channels = new Map<string, Set<WSContext>>();

  subscribe(projectId: string, ws: WSContext): () => void {
    let set = this.channels.get(projectId);
    if (!set) {
      set = new Set<WSContext>();
      this.channels.set(projectId, set);
    }
    set.add(ws);

    return () => {
      const current = this.channels.get(projectId);
      if (!current) return;
      current.delete(ws);
      if (current.size === 0) {
        this.channels.delete(projectId);
      }
    };
  }

  broadcast(projectId: string, event: WsEvent): void {
    const payload = JSON.stringify(event);
    const targets = [this.channels.get(projectId), this.channels.get("*")];
    for (const set of targets) {
      if (!set) continue;
      for (const ws of set) {
        try {
          if (ws.readyState === 1) {
            ws.send(payload);
          }
        } catch {
          // Socket may already be closing; cleanup happens on onClose
        }
      }
    }
  }

  getConnectionCount(projectId?: string): number {
    if (projectId) {
      return this.channels.get(projectId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.channels.values()) {
      total += set.size;
    }
    return total;
  }

  closeAll(): void {
    for (const set of this.channels.values()) {
      for (const ws of set) {
        try {
          ws.close(1001, "Server shutting down");
        } catch {
          // ignore
        }
      }
    }
    this.channels.clear();
  }
}
