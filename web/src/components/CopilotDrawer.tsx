import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Send, Sparkles, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import type { ChatMessage } from "@komaslate/shared";
import { api } from "../lib/api";
import { useStudioStore } from "../stores/studioStore";

interface CopilotDrawerProps {
  projectId: string;
}

export function CopilotDrawer({ projectId }: CopilotDrawerProps) {
  const queryClient = useQueryClient();
  const closeDrawer = useStudioStore((s) => s.closeDrawer);
  const streamingMessage = useStudioStore((s) => s.streamingMessage);

  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["copilot", projectId],
    queryFn: () => api.listCopilotMessages(projectId),
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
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
    <aside
      aria-label="项目助手"
      className="fixed inset-y-0 right-0 top-12 w-full max-w-[420px] bg-surface border-l border-hairline z-30 flex flex-col shadow-2xl"
    >
      <div className="h-12 shrink-0 px-4 border-b border-hairline flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber" strokeWidth={1.5} />
          <h2 className="text-sm font-medium text-ink">项目助手</h2>
        </div>
        <button
          type="button"
          onClick={closeDrawer}
          className="h-7 w-7 rounded border border-hairline bg-sunken text-muted hover:text-ink inline-flex items-center justify-center"
          aria-label="关闭助手"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Message Stream */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-3">
        {isLoading ? (
          <div className="text-xs text-muted text-center py-8">正在加载对话…</div>
        ) : messages.length === 0 && !streamingMessage ? (
          <div className="rounded border border-dashed border-hairline p-4 text-xs text-muted leading-relaxed">
            你可以直接让我检查当前分镜、修改指定镜头提示词，或触发补画首帧/转视频操作。涉及修改或生图的操作会先请求你的确认。
          </div>
        ) : null}

        {messages.map((msg: ChatMessage) => {
          const isUser = msg.role === "user";
          const conf = msg.confirmation;
          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1.5 ${isUser ? "items-end" : "items-start"}`}
            >
              {msg.content ? (
                <div
                  className={`max-w-[90%] rounded-md px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? "bg-amber text-amber-ink font-medium"
                      : "bg-sunken border border-hairline text-ink"
                  }`}
                >
                  {msg.content}
                </div>
              ) : null}

              {conf ? (
                <div className="w-full rounded-md border border-amber/60 bg-sunken p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-amber">
                      {conf.toolName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                        conf.status === "approved"
                          ? "bg-success/15 text-success"
                          : conf.status === "rejected"
                            ? "bg-error/15 text-error"
                            : "bg-amber-soft text-amber"
                      }`}
                    >
                      {conf.status === "approved"
                        ? "已批准"
                        : conf.status === "rejected"
                          ? "已拒绝"
                          : "待确认"}
                    </span>
                  </div>

                  <p className="text-xs text-ink">{conf.summary}</p>

                  {Object.keys(conf.args).length > 0 ? (
                    <pre className="p-2 rounded bg-surface border border-hairline font-mono text-[10px] text-muted overflow-x-auto">
                      {JSON.stringify(conf.args, null, 2)}
                    </pre>
                  ) : null}

                  {conf.status === "pending" ? (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={confirmMutation.isPending}
                        onClick={() =>
                          confirmMutation.mutate({ id: conf.id, approved: true })
                        }
                        className="h-7 px-3 rounded bg-amber text-amber-ink text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90"
                      >
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>批准执行</span>
                      </button>

                      <button
                        type="button"
                        disabled={confirmMutation.isPending}
                        onClick={() =>
                          confirmMutation.mutate({ id: conf.id, approved: false })
                        }
                        className="h-7 px-3 rounded border border-hairline bg-surface text-muted hover:text-error text-xs inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>拒绝</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}

        {streamingMessage ? (
          <div className="flex flex-col items-start">
            <div className="max-w-[90%] rounded-md px-3 py-2 text-xs leading-relaxed bg-sunken border border-hairline text-ink whitespace-pre-wrap">
              {streamingMessage.content}
              <span className="inline-block w-1.5 h-3.5 ml-1 bg-amber animate-pulse align-middle" />
            </div>
          </div>
        ) : null}
      </div>

      {/* Input */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-hairline bg-surface flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入指令，如：把第 2 镜改成雨夜特写…"
          className="flex-1 h-9 px-3 rounded border border-hairline bg-sunken text-xs text-ink placeholder:text-muted focus:outline-none focus:border-amber"
        />
        <button
          type="submit"
          disabled={sendMutation.isPending || !input.trim()}
          className="h-9 px-3 rounded bg-amber text-amber-ink hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center"
          aria-label="发送"
        >
          {sendMutation.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
          ) : (
            <Send className="w-4 h-4" strokeWidth={1.75} />
          )}
        </button>
      </form>
    </aside>
  );
}
