import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChatCircleText,
  Check,
  CircleNotch,
  PaperPlaneTilt,
  Stop,
  Trash,
  XCircle,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import type { ChatMessage } from "@komaslate/shared";
import { api } from "../lib/api";
import { useStudioStore } from "../stores/studioStore";
import {
  Badge,
  Button,
  Callout,
  CalloutText,
  Card,
  EmptyState,
  Input,
  Kbd,
  ScrollArea,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SimpleTooltip,
} from "./ui";

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded-sm bg-sunken px-1 py-0.5 font-mono text-xs text-ink"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function isTableSeparatorLine(line: string): boolean {
  return /^\|?[\s:|-]+\|[\s:|-]*$/.test(line.trim());
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

/** Lightweight, zero-dependency markdown renderer for Copilot responses (headings, lists, code, tables). */
function CopilotMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Markdown table block
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]!)) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().includes("|")) {
        rows.push(splitTableRow(lines[i]!.trim()));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="w-full overflow-x-auto rounded-md border border-hairline bg-sunken/70 my-1">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-hairline text-muted">
                {headers.map((h, hi) => (
                  <th key={hi} className="px-2.5 py-1.5 font-medium whitespace-nowrap">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {rows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 text-ink align-top">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Heading lines
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <div key={`h-${i}`} className="text-sm font-semibold text-ink pt-1">
          {renderInlineMarkdown(headingMatch[2]!)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Bullet / numbered lists
    if (/^([-*]|\d+\.)\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^([-*]|\d+\.)\s+/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^([-*]|\d+\.)\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="flex flex-col gap-1 pl-4 list-disc text-sm text-ink">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed break-words">
              {renderInlineMarkdown(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="text-sm leading-relaxed text-ink break-words">
        {renderInlineMarkdown(trimmed)}
      </p>,
    );
    i += 1;
  }

  return <div className="flex flex-col gap-1.5 min-w-0 break-words">{blocks}</div>;
}

interface CopilotDrawerProps {
  projectId: string;
}

export function CopilotDrawer({ projectId }: CopilotDrawerProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const streamingMessage = useStudioStore((s) => s.streamingMessage);
  const copilotStatus = useStudioStore((s) => s.copilotStatus);
  const setCopilotStatus = useStudioStore((s) => s.setCopilotStatus);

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

  const abortMutation = useMutation({
    mutationFn: () => api.abortCopilot(projectId),
    onSuccess: () => {
      setCopilotStatus({ phase: "idle" });
      toast.success("已停止助手生成");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "中断失败");
    },
  });

  const clearMutation = useMutation({
    mutationFn: () => api.clearCopilotMessages(projectId),
    onSuccess: () => {
      queryClient.setQueryData(["copilot", projectId], []);
      toast.success("已清空当前项目对话记录");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "清空对话失败");
    },
  });

  const isBusy = sendMutation.isPending || copilotStatus.phase !== "idle";

  const statusText =
    copilotStatus.phase === "tool"
      ? copilotStatus.label || `正在调用 ${copilotStatus.toolName || "工作室工具"}…`
      : copilotStatus.phase === "streaming"
        ? "正在生成回复…"
        : "正在思考与编排…";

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
    if (!trimmed || isBusy) return;
    sendMutation.mutate(trimmed);
  };

  return (
    <Sheet open onOpenChange={(open) => { if (!open) closeDrawer(); }}>
      <SheetContent size="md" aria-label="项目助手">
        <SheetHeader>
          <div className="flex items-center justify-between gap-2 pr-8">
            <div className="flex items-center gap-2">
              <ChatCircleText className="size-4 text-muted" />
              <SheetTitle className="text-md font-semibold">项目助手</SheetTitle>
            </div>
            <SimpleTooltip content="清空对话历史">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => clearMutation.mutate()}
                disabled={isBusy || clearMutation.isPending}
                aria-label="清空对话"
                className="text-muted hover:text-ink"
              >
                <Trash className="size-4" />
              </Button>
            </SimpleTooltip>
          </div>
          <SheetDescription className="text-xs text-muted">
            对话调整分镜、提示词与批量生成任务
          </SheetDescription>
        </SheetHeader>

        {/* Message Stream */}
        <ScrollArea className="flex-1 min-h-0" scrollbars="vertical">
          <div className="p-5 flex flex-col gap-4 w-full min-w-0">
            {isLoading ? (
              <div className="py-10 text-center text-xs text-muted">正在加载对话…</div>
            ) : messages.length === 0 && !streamingMessage ? (
              <EmptyState
                icon={<ChatCircleText className="size-5 text-muted" />}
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
                  className={`w-full min-w-0 flex flex-col gap-2.5 ${isUser ? "items-end" : "items-start"}`}
                >
                  {msg.content && !(msg.role === "tool" && conf) ? (
                    <div
                      className={`max-w-[92%] min-w-0 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed overflow-hidden ${
                        isUser
                          ? "bg-[var(--ks-primary-bg)] text-[var(--ks-primary-ink)] font-medium whitespace-pre-wrap break-words"
                          : "border border-hairline bg-surface-elevated/70 text-ink"
                      }`}
                    >
                      {isUser ? msg.content : <CopilotMarkdown content={msg.content} />}
                    </div>
                  ) : null}

                  {conf ? (
                    <Card variant="surface" size="2" className="w-full min-w-0 overflow-hidden flex flex-col gap-3">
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
                        <Callout size="1" variant="soft" color="red">
                          <CalloutText className="break-all">{conf.error}</CalloutText>
                        </Callout>
                      ) : null}

                      {Object.keys(conf.args).length > 0 ? (
                        <pre className="w-full max-w-full rounded-md border border-hairline bg-sunken p-2.5 font-mono text-xs text-muted whitespace-pre-wrap break-all overflow-x-auto">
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
                    </Card>
                  ) : null}
                </div>
              );
            })}

            {streamingMessage ? (
              <div className="flex flex-col items-start">
                <div className="max-w-[90%] rounded-2xl border border-hairline bg-surface-elevated/70 px-3.5 py-2.5 text-sm leading-relaxed text-ink whitespace-pre-wrap">
                  {streamingMessage.content}
                  <span className="inline-block w-1.5 h-3.5 ml-1 bg-muted animate-pulse align-middle" />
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
          {isBusy ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-sunken/80 px-3 py-1.5 text-xs">
              <span className="flex items-center gap-2 text-muted min-w-0">
                <CircleNotch className="size-3.5 animate-spin text-amber shrink-0" />
                <span className="truncate">{statusText}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => abortMutation.mutate()}
                disabled={abortMutation.isPending}
                className="h-6 px-2 text-xs text-muted hover:text-error shrink-0"
              >
                <Stop className="size-3.5" weight="fill" />
                <span>停止</span>
              </Button>
            </div>
          ) : null}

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
              disabled={isBusy || !input.trim()}
              aria-label="发送"
            >
              {isBusy ? (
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
