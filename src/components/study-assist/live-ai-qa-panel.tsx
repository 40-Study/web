"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  RefreshCw,
  Sparkles,
  Square,
  SquarePen,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getErrorMessage } from "@/lib/error-messages";
import { isAiUnavailable } from "@/services/ai.service";
import {
  streamStudyAsk,
  studyAssistService,
  type StudyContextInfo,
  type StudyScope,
} from "@/services/study-assist.service";
import { studyTimestamp } from "@/lib/study-assist";
import { useAuthStore } from "@/stores/auth.store";
import { AiChatMessage } from "@/components/ai/ai-chat-message";
import {
  newSessionId,
  readChat,
  writeChat,
  type ChatMessage,
  type StoredChat,
} from "@/components/ai/chat-storage";
import { finalizeThinkingSteps, mergeThinkingStep } from "@/components/ai/chat-thinking";
import { replyAnnouncement } from "@/components/ai/reply-announcement";

const LIVE_QUESTION_MAX = 2000;

const LIVE_SUGGESTIONS = [
  "Tóm tắt nhanh phần thầy/cô vừa giảng giúp em",
  "Giải thích lại ý chính vừa rồi kèm ví dụ dễ hiểu",
  "Có lỗi nào dễ gặp cần lưu ý trong đoạn vừa giảng không?",
];

interface Props {
  scope: StudyScope;
  onClose?: () => void;
  className?: string;
}

/**
 * Bảng hỏi đáp AI bám sát nội dung buổi giảng live (phong cách Light tối giản của AIZ):
 * - Đọc trạng thái bản chép lời của giáo viên từ `/api/study-assist/status`.
 * - Gửi câu hỏi tới `/api/study-assist/ask/stream` (SSE) kèm tiến trình suy nghĩ realtime kiểu AIZ.
 * - Mọi câu trả lời bám sát lời giảng + học liệu giáo viên đã đồng bộ và trích dẫn mốc `[MM:SS]`.
 */
export function LiveAiQaPanel({ scope, onClose, className }: Props) {
  const userId = useAuthStore((s) => s.user?.id ?? "");
  const scopeId = scope.session_id ?? scope.lesson_id ?? "live";
  const storageKey = `fortex:live-qa:${scopeId}:${userId || "anon"}`;

  const [chat, setChat] = useState<StoredChat>({ sessionId: "", messages: [] });
  const [isSending, setIsSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [contextInfo, setContextInfo] = useState<StudyContextInfo | null>(null);
  const [summary, setSummary] = useState<string[]>([]);
  const [refreshingCtx, setRefreshingCtx] = useState(false);

  const controller = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setChat(readChat(storageKey));
  }, [storageKey]);

  useEffect(() => () => controller.current?.abort(), []);

  const refreshContext = useCallback(async () => {
    setRefreshingCtx(true);
    try {
      const status = await studyAssistService.status(scope);
      setContextInfo(status.context ?? null);
      if (status.pool?.summary?.length) {
        setSummary(status.pool.summary);
      }
    } catch {
      /* giữ trạng thái cũ nếu mạng chập chờn */
    } finally {
      setRefreshingCtx(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeId]);

  useEffect(() => {
    void refreshContext();
    const timer = setInterval(() => void refreshContext(), 15000);
    return () => clearInterval(timer);
  }, [refreshContext]);

  const last = chat.messages[chat.messages.length - 1];
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [chat.messages.length, last?.content, last?.thinkingSteps?.length]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft]);

  const update = useCallback(
    (fn: (prev: StoredChat) => StoredChat) => {
      setChat((prev) => {
        const next = fn(prev);
        writeChat(storageKey, next);
        return next;
      });
    },
    [storageKey]
  );

  const patchMessage = useCallback(
    (id: string, patch: Partial<ChatMessage> | ((m: ChatMessage) => Partial<ChatMessage>)) =>
      update((prev) => ({
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === id ? { ...m, ...(typeof patch === "function" ? patch(m) : patch) } : m
        ),
      })),
    [update]
  );

  const ask = useCallback(
    async (question: string, chatSessionId: string, replyId: string) => {
      const abort = new AbortController();
      controller.current = abort;
      const startedAt = Date.now();
      setIsSending(true);
      try {
        const result = await streamStudyAsk(
          { ...scope, question, chat_session_id: chatSessionId },
          (piece) => {
            patchMessage(replyId, (m) => ({ content: m.content + piece }));
          },
          abort.signal,
          (thinking) => {
            patchMessage(replyId, (m) => ({
              thinkingStartedAt: m.thinkingStartedAt ?? startedAt,
              thinkingSteps: mergeThinkingStep(m.thinkingSteps ?? [], thinking),
            }));
          }
        );
        const now = Date.now();
        const aborted = result.outcome === "aborted";
        patchMessage(replyId, (m) => ({
          status: aborted ? "stopped" : "done",
          thinkingDurationMs: m.thinkingSteps?.length
            ? Math.max(1, now - (m.thinkingStartedAt ?? startedAt))
            : m.thinkingDurationMs,
          ...(m.thinkingSteps?.length
            ? {
                thinkingSteps: finalizeThinkingSteps(
                  m.thinkingSteps,
                  aborted ? "stopped" : "completed",
                  now
                ),
              }
            : {}),
        }));
        if (result.sessionId && result.sessionId !== chatSessionId) {
          update((prev) =>
            prev.sessionId === chatSessionId ? { ...prev, sessionId: result.sessionId! } : prev
          );
        }
      } catch (error) {
        const now = Date.now();
        patchMessage(replyId, (m) => ({
          ...(isAiUnavailable(error)
            ? { status: "unavailable" as const }
            : { status: "error" as const, error: getErrorMessage(error) }),
          ...(m.thinkingSteps?.length
            ? {
                thinkingSteps: finalizeThinkingSteps(m.thinkingSteps, "failed", now),
                thinkingDurationMs: Math.max(1, now - (m.thinkingStartedAt ?? startedAt)),
              }
            : {}),
        }));
      } finally {
        if (controller.current === abort) controller.current = null;
        setIsSending(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patchMessage, scopeId, update]
  );

  const send = useCallback(
    (raw = draft) => {
      const text = raw.trim();
      if (!text || text.length > LIVE_QUESTION_MAX || controller.current) return false;
      const replyId = newSessionId();
      const chatSessionId = chat.sessionId || newSessionId();
      const now = Date.now();
      update((prev) => ({
        sessionId: chatSessionId,
        messages: [
          ...prev.messages,
          { id: newSessionId(), role: "user", content: text, status: "done" },
          {
            id: replyId,
            role: "assistant",
            content: "",
            status: "streaming",
            thinkingStartedAt: now,
            thinkingSteps: [],
          },
        ],
      }));
      setDraft("");
      void ask(text, chatSessionId, replyId);
      return true;
    },
    [ask, chat.sessionId, draft, update]
  );

  const retry = useCallback(
    (replyId: string) => {
      if (controller.current) return;
      const index = chat.messages.findIndex((m) => m.id === replyId);
      const question = chat.messages.slice(0, index).reverse().find((m) => m.role === "user");
      if (index < 0 || !question) return;
      patchMessage(replyId, {
        content: "",
        status: "streaming",
        error: undefined,
        thinkingSteps: [],
        thinkingStartedAt: Date.now(),
        thinkingDurationMs: undefined,
      });
      void ask(question.content, chat.sessionId || newSessionId(), replyId);
    },
    [ask, chat.messages, chat.sessionId, patchMessage]
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(() => {
    controller.current?.abort();
    update(() => ({ sessionId: newSessionId(), messages: [] }));
  }, [update]);

  const tooLong = draft.length > LIVE_QUESTION_MAX;
  const canSend = Boolean(draft.trim()) && !tooLong;
  const hasContext =
    Boolean(contextInfo && (contextInfo.segment_count > 0 || contextInfo.has_materials)) ||
    summary.length > 0;

  return (
    <section
      aria-label="Hỏi đáp AI theo bài giảng live"
      className={cn("flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-white text-foreground dark:bg-slate-950", className)}
    >
      {/* Header tinh gọn — không nhiều đường kẻ ngang */}
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">Hỏi AI theo bài giảng</h2>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={reset}
            disabled={chat.messages.length === 0}
            title="Cuộc trò chuyện mới"
            aria-label="Cuộc trò chuyện mới"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-slate-800"
          >
            <SquarePen className="h-4 w-4" aria-hidden="true" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Đóng"
              aria-label="Đóng bảng Hỏi AI"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Pill trạng thái gọn nhẹ thay cho thanh ngăn cách */}
      <div className="shrink-0 px-4 pb-2">
        <div
          className={cn(
            "flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[11px]",
            hasContext
              ? "bg-emerald-50/90 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "bg-slate-100/80 text-muted-foreground dark:bg-slate-900"
          )}
        >
          {hasContext ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="truncate font-medium">
                {contextInfo && contextInfo.segment_count > 0
                  ? `Bám sát ${contextInfo.segment_count} đoạn lời giảng (đến ${studyTimestamp(contextInfo.last_end)})`
                  : "Đã có học liệu / tóm tắt bài giảng"}
              </span>
              {contextInfo?.has_materials && (
                <span className="shrink-0 rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200">
                  + Học liệu
                </span>
              )}
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="truncate">Chờ giáo viên bật chép lời hoặc cập nhật nội dung giảng…</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => void refreshContext()}
            disabled={refreshingCtx}
            title="Cập nhật lời giảng mới nhất"
            aria-label="Cập nhật lời giảng mới nhất"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-current opacity-65 transition-opacity hover:opacity-100"
          >
            <RefreshCw className={cn("h-3 w-3", refreshingCtx && "animate-spin")} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Khu vực hội thoại */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {chat.messages.length === 0 ? (
          <div className="flex h-full flex-col justify-center gap-4">
            <div className="px-2 text-center">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-foreground">Hỏi ngay về đoạn thầy/cô vừa giảng</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Trợ lý AI bám sát bản chép lời buổi live, dẫn mốc thời gian và không bịa kiến thức ngoài bài.
              </p>
            </div>

            {summary.length > 0 && (
              <div className="rounded-2xl bg-slate-50 p-3.5 text-xs text-foreground dark:bg-slate-900">
                <p className="mb-1.5 font-semibold text-foreground">Ý chính thầy/cô vừa giảng:</p>
                <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                  {summary.slice(0, 4).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col gap-2">
              {LIVE_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => send(s)}
                  className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-left text-xs text-foreground transition-colors hover:bg-blue-50/70 hover:text-blue-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol aria-label="Hỏi đáp theo bài giảng" aria-busy={isSending} className="space-y-5">
            {chat.messages.map((m) => (
              <AiChatMessage key={m.id} message={m} canRetry={!isSending} onRetry={retry} />
            ))}
          </ol>
        )}
        <p role="status" className="sr-only">
          {replyAnnouncement(chat.messages, isSending)}
        </p>
        <div ref={endRef} />
      </div>

      {/* Khung nhập nổi gọn gàng — không viền kẻ ngang, không hộp focus xanh vuông */}
      <div className="shrink-0 bg-white px-3.5 pb-3.5 pt-1 dark:bg-slate-950">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <div
            className={cn(
              "rounded-2xl bg-slate-50 px-3.5 py-2.5 ring-1 transition-all dark:bg-slate-900",
              tooLong
                ? "ring-red-400"
                : "ring-slate-200/80 focus-within:bg-white focus-within:ring-blue-500/40 focus-within:shadow-sm dark:ring-slate-800 dark:focus-within:bg-slate-900"
            )}
          >
            <textarea
              ref={textareaRef}
              aria-label="Câu hỏi về bài giảng live"
              rows={2}
              value={draft}
              placeholder="Hỏi về đoạn thầy/cô vừa giảng…"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
              className="max-h-28 w-full resize-none border-0 bg-transparent px-0.5 py-0.5 text-sm leading-relaxed text-foreground !shadow-none outline-none placeholder:text-slate-400 focus:!shadow-none focus:outline-none focus-visible:!shadow-none focus-visible:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Enter để gửi</span>
              {isSending ? (
                <button
                  type="button"
                  onClick={stop}
                  aria-label="Dừng"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white hover:bg-slate-800"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="Gửi câu hỏi live"
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full transition-colors",
                    canSend
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "cursor-not-allowed bg-slate-200/80 text-slate-400 dark:bg-slate-800"
                  )}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
          {tooLong && (
            <p role="alert" className="mt-1.5 text-xs text-red-600">
              Câu hỏi tối đa {LIVE_QUESTION_MAX} ký tự ({draft.length}/{LIVE_QUESTION_MAX}).
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
