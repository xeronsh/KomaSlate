import type { EntityType, Job, JobKind } from "@komaslate/shared";
import { nowIso, type KomaDb } from "../db/index.js";
import type { WsHub } from "../ws.js";

export interface JobExecutionContext {
  jobId: string;
  signal: AbortSignal;
  setProgress: (progress: number, message?: string) => void;
}

export type JobHandler = (ctx: JobExecutionContext) => Promise<Record<string, unknown> | void>;

export interface EnqueueJobOptions {
  projectId: string;
  entityType?: EntityType | null;
  entityId?: string | null;
  kind: JobKind;
  message?: string | null;
  preflight?: Job["preflight"];
  input?: Record<string, unknown> | null;
}

interface QueuedTask {
  jobId: string;
  projectId: string;
  handler: JobHandler;
}

function isAbortError(err: unknown, signal: AbortSignal): boolean {
  if (signal.aborted) return true;
  if (err instanceof Error) {
    return err.name === "AbortError" || err.message.toLowerCase().includes("abort");
  }
  return false;
}

export class JobQueue {
  private readonly controllers = new Map<string, AbortController>();
  private readonly pendingByProject = new Map<string, QueuedTask[]>();
  private readonly activeProjects = new Set<string>();
  private readonly idleWaiters: Array<() => void> = [];

  constructor(
    private readonly db: KomaDb,
    private readonly wsHub: WsHub,
  ) {}

  enqueue(opts: EnqueueJobOptions, handler: JobHandler): Job {
    const job = this.db.createJob({
      projectId: opts.projectId,
      entityType: opts.entityType ?? null,
      entityId: opts.entityId ?? null,
      kind: opts.kind,
      status: "queued",
      progress: 0,
      message: opts.message ?? "排队中...",
      preflight: opts.preflight ?? null,
      input: opts.input ?? null,
    });

    const controller = new AbortController();
    this.controllers.set(job.id, controller);

    const list = this.pendingByProject.get(opts.projectId) ?? [];
    list.push({ jobId: job.id, projectId: opts.projectId, handler });
    this.pendingByProject.set(opts.projectId, list);

    this.wsHub.broadcast(opts.projectId, {
      type: "job:updated",
      projectId: opts.projectId,
      job,
    });

    queueMicrotask(() => {
      void this.drainProject(opts.projectId);
    });

    return job;
  }

  /**
   * Run a job immediately and await its result (still persisted & broadcasted).
   */
  async runNow<T extends Record<string, unknown>>(
    opts: EnqueueJobOptions,
    handler: (ctx: JobExecutionContext) => Promise<T>,
  ): Promise<{ job: Job; result: T }> {
    let resolvedResult!: T;
    const job = this.db.createJob({
      projectId: opts.projectId,
      entityType: opts.entityType ?? null,
      entityId: opts.entityId ?? null,
      kind: opts.kind,
      status: "running",
      progress: 0,
      message: opts.message ?? "处理中...",
      preflight: opts.preflight ?? null,
      input: opts.input ?? null,
    });
    const startedJob = this.db.updateJob(job.id, { startedAt: nowIso() })!;
    this.wsHub.broadcast(opts.projectId, {
      type: "job:updated",
      projectId: opts.projectId,
      job: startedJob,
    });

    const controller = new AbortController();
    this.controllers.set(job.id, controller);

    try {
      resolvedResult = await handler({
        jobId: job.id,
        signal: controller.signal,
        setProgress: (progress, message) => this.updateProgress(job.id, opts.projectId, progress, message),
      });
      const doneJob = this.db.updateJob(job.id, {
        status: "succeeded",
        progress: 100,
        message: "已完成",
        output: resolvedResult,
        finishedAt: nowIso(),
      })!;
      this.wsHub.broadcast(opts.projectId, {
        type: "job:updated",
        projectId: opts.projectId,
        job: doneJob,
      });
      return { job: doneJob, result: resolvedResult };
    } catch (err) {
      const cancelled = isAbortError(err, controller.signal);
      const errMsg = err instanceof Error ? err.message : String(err);
      const failedJob = this.db.updateJob(job.id, {
        status: cancelled ? "cancelled" : "failed",
        error: cancelled ? "任务已取消" : errMsg,
        message: cancelled ? "已取消" : "执行失败",
        finishedAt: nowIso(),
      })!;
      this.wsHub.broadcast(opts.projectId, {
        type: "job:updated",
        projectId: opts.projectId,
        job: failedJob,
      });
      throw err;
    } finally {
      this.controllers.delete(job.id);
    }
  }

  private updateProgress(jobId: string, projectId: string, progress: number, message?: string): void {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    const updated = this.db.updateJob(jobId, {
      progress: clamped,
      ...(message !== undefined ? { message } : {}),
    });
    if (updated) {
      this.wsHub.broadcast(projectId, {
        type: "job:updated",
        projectId,
        job: updated,
      });
    }
  }

  private async drainProject(projectId: string): Promise<void> {
    if (this.activeProjects.has(projectId)) return;
    this.activeProjects.add(projectId);

    try {
      while (true) {
        const list = this.pendingByProject.get(projectId);
        const task = list?.shift();
        if (!task) {
          this.pendingByProject.delete(projectId);
          break;
        }

        const controller = this.controllers.get(task.jobId);
        if (!controller || controller.signal.aborted) {
          const cancelled = this.db.updateJob(task.jobId, {
            status: "cancelled",
            message: "已取消",
            finishedAt: nowIso(),
          });
          if (cancelled) {
            this.wsHub.broadcast(projectId, {
              type: "job:updated",
              projectId,
              job: cancelled,
            });
          }
          this.controllers.delete(task.jobId);
          continue;
        }

        const running = this.db.updateJob(task.jobId, {
          status: "running",
          startedAt: nowIso(),
          progress: 5,
        });
        if (running) {
          this.wsHub.broadcast(projectId, {
            type: "job:updated",
            projectId,
            job: running,
          });
        }

        try {
          const output = await task.handler({
            jobId: task.jobId,
            signal: controller.signal,
            setProgress: (progress, message) => this.updateProgress(task.jobId, projectId, progress, message),
          });

          if (controller.signal.aborted) {
            const cancelled = this.db.updateJob(task.jobId, {
              status: "cancelled",
              message: "已取消",
              finishedAt: nowIso(),
            });
            if (cancelled) {
              this.wsHub.broadcast(projectId, {
                type: "job:updated",
                projectId,
                job: cancelled,
              });
            }
          } else {
            const succeeded = this.db.updateJob(task.jobId, {
              status: "succeeded",
              progress: 100,
              message: "已完成",
              output: output ?? null,
              finishedAt: nowIso(),
            });
            if (succeeded) {
              this.wsHub.broadcast(projectId, {
                type: "job:updated",
                projectId,
                job: succeeded,
              });
            }
          }
        } catch (err) {
          const cancelled = isAbortError(err, controller.signal);
          const errMsg = err instanceof Error ? err.message : String(err);
          const finished = this.db.updateJob(task.jobId, {
            status: cancelled ? "cancelled" : "failed",
            message: cancelled ? "已取消" : "执行失败",
            error: cancelled ? "任务已取消" : errMsg,
            finishedAt: nowIso(),
          });
          if (finished) {
            this.wsHub.broadcast(projectId, {
              type: "job:updated",
              projectId,
              job: finished,
            });
          }
        } finally {
          this.controllers.delete(task.jobId);
        }
      }
    } finally {
      this.activeProjects.delete(projectId);
      if (this.activeProjects.size === 0 && this.pendingByProject.size === 0) {
        const waiters = this.idleWaiters.splice(0);
        for (const resolve of waiters) resolve();
      }
    }
  }

  cancel(jobId: string): Job | null {
    const job = this.db.getJob(jobId);
    if (!job) return null;
    if (job.status === "succeeded" || job.status === "failed" || job.status === "cancelled") {
      return job;
    }

    const controller = this.controllers.get(jobId);
    if (controller) {
      controller.abort(new Error("Cancelled by user"));
    }

    // If still queued, remove from pending and mark cancelled immediately
    if (job.status === "queued") {
      const list = this.pendingByProject.get(job.projectId);
      if (list) {
        const idx = list.findIndex((t) => t.jobId === jobId);
        if (idx >= 0) list.splice(idx, 1);
      }
      this.controllers.delete(jobId);
      const updated = this.db.updateJob(jobId, {
        status: "cancelled",
        message: "已取消",
        finishedAt: nowIso(),
      })!;
      this.wsHub.broadcast(job.projectId, {
        type: "job:updated",
        projectId: job.projectId,
        job: updated,
      });
      return updated;
    }

    return this.db.getJob(jobId);
  }

  cancelAll(): void {
    for (const controller of this.controllers.values()) {
      controller.abort(new Error("Server shutting down"));
    }
    this.pendingByProject.clear();
  }

  waitForIdle(): Promise<void> {
    if (this.activeProjects.size === 0 && this.pendingByProject.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleWaiters.push(resolve);
    });
  }
}
