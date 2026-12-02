import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ChatMessage, WsEvent } from "@komaslate/shared";
import type { ProjectBundle } from "./api";
import { useStudioStore } from "../stores/studioStore";

function buildWsUrl(projectId: string): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/projects/${encodeURIComponent(projectId)}`;
}

/**
 * Connects to `/ws/projects/:id` with auto-reconnect and keeps TanStack Query caches
 * + Zustand active job / chat stream state synchronized.
 */
export function useProjectWebSocket(projectId: string | undefined) {
  const queryClient = useQueryClient();
  const upsertJob = useStudioStore((s) => s.upsertJob);
  const appendChatDelta = useStudioStore((s) => s.appendChatDelta);
  const setCopilotStatus = useStudioStore((s) => s.setCopilotStatus);

  useEffect(() => {
    if (!projectId) return;

    let closed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const handleEvent = (event: WsEvent) => {
      if (event.projectId !== projectId) return;

      switch (event.type) {
        case "project:updated": {
          queryClient.setQueryData<ProjectBundle | undefined>(
            ["project", projectId],
            (prev) => (prev ? { ...prev, project: event.project } : prev),
          );
          queryClient.invalidateQueries({ queryKey: ["projects"] });
          break;
        }
        case "character:updated": {
          queryClient.setQueryData<ProjectBundle | undefined>(
            ["project", projectId],
            (prev) => {
              if (!prev) return prev;
              const exists = prev.characters.some((c) => c.id === event.character.id);
              const characters = exists
                ? prev.characters.map((c) =>
                    c.id === event.character.id ? event.character : c,
                  )
                : [...prev.characters, event.character].sort(
                    (a, b) => a.sortOrder - b.sortOrder,
                  );
              return { ...prev, characters };
            },
          );
          queryClient.invalidateQueries({ queryKey: ["versions", projectId] });
          break;
        }
        case "character:deleted": {
          queryClient.setQueryData<ProjectBundle | undefined>(
            ["project", projectId],
            (prev) =>
              prev
                ? {
                    ...prev,
                    characters: prev.characters.filter((c) => c.id !== event.characterId),
                  }
                : prev,
          );
          break;
        }
        case "shot:updated": {
          queryClient.setQueryData<ProjectBundle | undefined>(
            ["project", projectId],
            (prev) => {
              if (!prev) return prev;
              const exists = prev.shots.some((sh) => sh.id === event.shot.id);
              const shots = exists
                ? prev.shots.map((sh) => (sh.id === event.shot.id ? event.shot : sh))
                : [...prev.shots, event.shot].sort((a, b) => a.sortOrder - b.sortOrder);
              return { ...prev, shots };
            },
          );
          queryClient.invalidateQueries({ queryKey: ["versions", projectId] });
          break;
        }
        case "shot:deleted": {
          queryClient.setQueryData<ProjectBundle | undefined>(
            ["project", projectId],
            (prev) =>
              prev
                ? {
                    ...prev,
                    shots: prev.shots.filter((sh) => sh.id !== event.shotId),
                  }
                : prev,
          );
          break;
        }
        case "job:updated": {
          upsertJob(event.job);
          if (event.job.status === "succeeded" || event.job.status === "failed") {
            queryClient.invalidateQueries({ queryKey: ["project", projectId] });
            queryClient.invalidateQueries({ queryKey: ["versions", projectId] });
          }
          break;
        }
        case "chat:message": {
          appendChatDelta(event.message.id, "", true);
          queryClient.setQueryData<ChatMessage[] | undefined>(
            ["copilot", projectId],
            (prev) => {
              if (!prev) return [event.message];
              const exists = prev.some((m) => m.id === event.message.id);
              return exists
                ? prev.map((m) => (m.id === event.message.id ? event.message : m))
                : [...prev, event.message];
            },
          );
          break;
        }
        case "chat:delta": {
          appendChatDelta(event.messageId, event.delta, event.done);
          if (event.done) {
            setCopilotStatus({ phase: "idle" });
            queryClient.invalidateQueries({ queryKey: ["copilot", projectId] });
          } else {
            setCopilotStatus({ phase: "streaming" });
          }
          break;
        }
        case "chat:status": {
          setCopilotStatus({
            phase: event.phase,
            toolName: event.toolName,
            label: event.label,
          });
          break;
        }
        case "chat:cleared": {
          appendChatDelta("__cleared__", "", true);
          setCopilotStatus({ phase: "idle" });
          queryClient.setQueryData(["copilot", projectId], []);
          break;
        }
      }
    };

    const connect = () => {
      if (closed) return;
      try {
        socket = new WebSocket(buildWsUrl(projectId));
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        attempt = 0;
      };

      socket.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(String(msg.data)) as WsEvent;
          handleEvent(parsed);
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        if (!closed) {
          scheduleReconnect();
        }
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    const scheduleReconnect = () => {
      if (closed) return;
      const delayMs = Math.min(10000, 1000 * Math.pow(2, attempt));
      attempt += 1;
      reconnectTimer = setTimeout(connect, delayMs);
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [projectId, queryClient, upsertJob, appendChatDelta]);
}
