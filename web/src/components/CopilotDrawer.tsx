import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CircleNotch,
  PaperPlaneTilt,
  Sparkle,
  XCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { ChatMessage } from "@komaslate/shared";
import { api } from "../lib/api";
import { useStudioStore } from "../stores/studioStore";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Kbd,
  ScrollArea,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui";

interface CopilotDrawerProps {
  projectId: string;
}

export function CopilotDrawer({ projectId }: CopilotDrawerProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const streamingMessage = useStudioStore((s) => s.streamingMessage);

  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["copilot", projectId],
    queryFn: () => api.listCopilotMessages(projectId),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingMessage?.content]);

  const sendMutation = useMutation({
    mutationFn: (text: string) => api.sendCopilotMessage(projectId, text),
    onSuccess: () => {
      setInput("");
      queryClient.invalidateQueries({ queryKey: ["copilot", projectId] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "发送失败");
    },
  });

  const confirmMutation = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }) =>
      api.confirmCopilotAction(id, approved),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["copilot", projectId] });
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      toast.success(vars.approved ? "已批准并执行操作" : "已拒绝该操作");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "确认操作失败");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sendMutation.isPending) return;
    sendMutation.mutate(trimmed);
  };

  return (
    <Sheet open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <SheetContent size="md" aria-label="项目助手">
        <SheetHeader>
          <div className="flex items-center gap-2">
            <Sparkle className="size-4 text-amber" weight="duotone" />
            <SheetTitle className="text-md font-semibold">项目助手</SheetTitle>
          </div>
          <SheetDescription className="text-xs text-muted">
            对话调整分镜、提示词与批量生成任务
          </SheetDescription>
        </SheetHeader>

        {/* Message Stream */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="p-5 flex flex-col gap-4">
            {isLoading ? (
              <div className="py-10 text-center text-xs text-muted">正在加载对话…</div>
            ) : messages.length === 0 && !streamingMessage ? (
              <EmptyState
                icon={<Sparkle className="size-5 text-amber" weight="duotone" />}
                title="项目导演助手"
                description="你可以直接让我检查当前分镜、修改指定镜头提示词，或触发补画首帧/转视频操作。涉及修改或生图的操作会先请求你的确认。"
                action={
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {[
                      { label: "检视当前分镜", prompt: "请帮我检查当前项目的角色与分镜节奏" },
                      { label: "润色第 1 镜提示词", prompt: "请把第 1 镜的画面提示词润色得更具电影质感" },
                      { label: "检查角色一致性", prompt: "请检查所有角色外观设定与各分镜描述是否一致" },
                    ].map((starter) => (
                      <Button
                        key={starter.label}
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={sendMutation.isPending}
                        onClick={() => sendMutation.mutate(starter.prompt)}
                      >
                        {starter.label}
                      </Button>
                    ))}
                  </div>
                }
              />
            ) : null}

            {messages.map((msg: ChatMessage) => {
              const isUser = msg.role === "user";
              const conf = msg.confirmation;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-2.5 ${isUser ? "items-end" : "items-start"}`}
                >
                  {msg.content && !(msg.role === "tool" && conf) ? (
                    <div
                      className={`max-w-[90%] rounded-md px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-specular ${
                        isUser
                          ? "bg-ink text-ground font-medium"
                          : "border border-hairline bg-sunken text-ink"
                      }`}
                    >
                      {msg.content}
                    </div>
                  ) : null}

                  {conf ? (
                    <div className="w-full rounded-md border border-hairline bg-sunken p-4 shadow-specular flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-ink">
                          {conf.toolName}
                        </span>
                        <Badge
                          variant={
                            conf.status === "approved"
                              ? "success"
                              : conf.status === "rejected"
                                ? "error"
                                : "amber"
                          }
                        >
                          {conf.status === "approved"
                            ? "已批准"
                            : conf.status === "rejected"
                              ? "已拒绝"
                              : "待确认"}
                        </Badge>
                      </div>

                      <p className="text-sm font-medium text-ink leading-snug">
                        {conf.summary}
                      </p>

                      {conf.error ? (
                        <p className="rounded-md border border-error/30 bg-error/10 px-2.5 py-1.5 text-xs text-error break-all">
                          {conf.error}
                        </p>
                      ) : null}

                      {Object.keys(conf.args).length > 0 ? (
                        <pre className="rounded-md border border-hairline bg-surface p-2.5 font-mono text-xs text-muted overflow-x-auto shadow-specular">
                          {JSON.stringify(conf.args, null, 2)}
                        </pre>
                      ) : null}

                      {conf.status === "pending" ? (
                        <div className="flex items-center gap-2 pt-0.5">
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={confirmMutation.isPending}
                            onClick={() =>
                              confirmMutation.mutate({ id: conf.id, approved: true })
                            }
                          >
                            <Check className="size-3.5" />
                            <span>批准执行</span>
                          </Button>

                          <Button
                            variant="danger"
                            size="sm"
                            disabled={confirmMutation.isPending}
                            onClick={() =>
                              confirmMutation.mutate({ id: conf.id, approved: false })
                            }
                          >
                            <XCircle className="size-3.5" />
                            <span>拒绝</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {streamingMessage ? (
              <div className="flex flex-col items-start">
                <div className="max-w-[90%] rounded-md border border-hairline bg-sunken px-3.5 py-2.5 text-sm leading-relaxed text-ink shadow-specular whitespace-pre-wrap">
                  {streamingMessage.content}
                  <span className="inline-block w-1.5 h-3.5 ml-1 bg-amber animate-pulse align-middle" />
                </div>
              </div>
            ) : null}

            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        {/* Input */}
        <form
          onSubmit={handleSubmit}
          className="shrink-0 border-t border-hairline bg-surface p-4 flex flex-col gap-2.5"
        >
          <div className="flex items-center gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入指令，如：把第 2 镜改成雨夜特写…"
              className="flex-1"
            />
            <Button
              type="submit"
              variant="primary"
              size="icon"
              disabled={sendMutation.isPending || !input.trim()}
              aria-label="发送"
            >
              {sendMutation.isPending ? (
                <CircleNotch className="size-4 animate-spin" />
              ) : (
                <PaperPlaneTilt className="size-4" />
              )}
            </Button>
          </div>
          <div className="flex items-center justify-between text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span>按</span>
              <Kbd>Enter</Kbd>
              <span>发送</span>
            </span>
            <span>变更与生成操作将先请求确认</span>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
