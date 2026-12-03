"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/lib/error-messages";
import {
  aiService,
  isAiUnavailable,
  parseAiChatActions,
  type AiChatAction,
  type AiChatPage,
  type AiChatRequest,
  type AiChatTurn,
} from "@/services/ai.service";
import { StreamNotSupportedError, streamChat } from "./chat-stream-client";
import { buildChatHistory } from "./chat-history";
import { finalizeThinkingSteps, mergeThinkingStep } from "./chat-thinking";
import {
  chatStorageKey,
  newSessionId,
  readChat,
  writeChat,
  type ChatActionStatus,
  type ChatMessage,
  type StoredChat,
} from "./chat-storage";
import { toRequestAttachments, type AiAttachmentItem } from "./global/ai-attachments";

export const MESSAGE_MAX_LENGTH = 4000;

const newId = () => newSessionId();

/** Ngữ cảnh gửi kèm một câu hỏi: trang đang xem (suy từ route) và các mục người dùng đính kèm. */
export interface ChatTurnContext {
  page?: AiChatPage;
  attachments?: AiAttachmentItem[];
}

function buildRequest(
  text: string,
  sessionId: string,
  context?: ChatTurnContext,
  history?: AiChatTurn[]
): AiChatRequest {
  const attachments = toRequestAttachments(context?.attachments);
  return {
    session_id: sessionId,
    message: text,
    ...(history && history.length > 0 ? { history } : {}),
    ...(context?.page ? { page: context.page } : {}),
    ...(attachments ? { attachments } : {}),
  };
}

const actionsPatch = (actions: AiChatAction[] | undefined): Partial<ChatMessage> =>
  actions && actions.length > 0
    ? { actions, actionStatuses: actions.map((): ChatActionStatus => "pending") }
    : { actions: undefined, actionStatuses: undefined };

/**
 * Trạng thái một cuộc trò chuyện với trợ lý AI: gửi (stream SSE, rơi về POST khi không stream được), dừng sinh,
 * thử lại câu cuối khi AI không khả dụng, bắt đầu cuộc trò chuyện mới. Lưu theo người dùng (chat-storage).
 */
export function useAiChat(userId: string) {
  const key = chatStorageKey(userId);
  const [chat, setChat] = useState<StoredChat>({ sessionId: "", messages: [] });
  const [isSending, setIsSending] = useState(false);
  const controller = useRef<AbortController | null>(null);
  /** Bản mới nhất của cuộc trò chuyện, để mọi lần ghi xuống localStorage diễn ra ĐỒNG BỘ (không chờ React render). */
  const chatRef = useRef<StoredChat>(chat);

  useEffect(() => {
    const stored = readChat(key);
    chatRef.current = stored;
    setChat(stored);
  }, [key]);

  // Tab khác cùng người dùng vừa đổi trạng thái thẻ hành động (đang gửi / đã gửi / đã huỷ): nhận theo để không gửi trùng.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return;
      const other = new Map(readChat(key).messages.map((m) => [m.id, m.actionStatuses]));
      const prev = chatRef.current;
      let changed = false;
      const messages = prev.messages.map((m) => {
        const incoming = other.get(m.id);
        if (!m.actions || !incoming || JSON.stringify(incoming) === JSON.stringify(m.actionStatuses)) return m;
        changed = true;
        return { ...m, actionStatuses: incoming };
      });
      if (!changed) return;
      const next = { ...prev, messages };
      chatRef.current = next;
      setChat(next);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  // Huỷ luồng đang chạy khi rời trang để không ghi chữ vào component đã gỡ.
  useEffect(() => () => controller.current?.abort(), []);

  const update = useCallback(
    (fn: (prev: StoredChat) => StoredChat) => {
      const next = fn(chatRef.current);
      chatRef.current = next;
      writeChat(key, next);
      setChat(next);
    },
    [key]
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
    async (text: string, sessionId: string, replyId: string, context?: ChatTurnContext) => {
      const abort = new AbortController();
      controller.current = abort;
      const startedAt = Date.now();
      setIsSending(true);
      let received = false;
      const history = buildChatHistory(chatRef.current.messages, replyId);
      try {
        const result = await streamChat(
          buildRequest(text, sessionId, context, history),
          (piece) => {
            received = true;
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
          ...actionsPatch(aborted ? undefined : result.actions),
          thinkingDurationMs: m.thinkingSteps?.length ? Math.max(1, now - (m.thinkingStartedAt ?? startedAt)) : m.thinkingDurationMs,
          ...(m.thinkingSteps?.length
            ? { thinkingSteps: finalizeThinkingSteps(m.thinkingSteps, aborted ? "stopped" : "completed", now) }
            : {}),
        }));
        adoptSessionId(sessionId, result.sessionId);
      } catch (error) {
        if (error instanceof StreamNotSupportedError && !received) {
          await fallback(text, sessionId, replyId, abort.signal, context, history);
        } else {
          markFailed(replyId, error, startedAt);
        }
      } finally {
        if (controller.current === abort) controller.current = null;
        setIsSending(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patchMessage]
  );

  async function fallback(
    text: string,
    sessionId: string,
    replyId: string,
    signal: AbortSignal,
    context?: ChatTurnContext,
    history?: AiChatTurn[]
  ) {
    try {
      const out = await aiService.chat(buildRequest(text, sessionId, context, history), signal);
      patchMessage(replyId, {
        content: out.response,
        status: "done",
        ...actionsPatch(parseAiChatActions(out.actions)),
      });
      adoptSessionId(sessionId, out.session_id);
    } catch (error) {
      if (signal.aborted) patchMessage(replyId, { status: "stopped" });
      else markFailed(replyId, error);
    }
  }

  /** Backend trả id khác id đã gửi thì lượt sau dùng id của backend; chỉ thay khi phiên chưa bị "mới" đè. */
  function adoptSessionId(sent: string, returned: string | undefined) {
    if (!returned || returned === sent) return;
    update((prev) => (prev.sessionId === sent ? { ...prev, sessionId: returned } : prev));
  }

  function markFailed(replyId: string, error: unknown, startedAt?: number) {
    const now = Date.now();
    patchMessage(replyId, (m) => ({
      ...(isAiUnavailable(error)
        ? { status: "unavailable" as const }
        : { status: "error" as const, error: getErrorMessage(error) }),
      ...(m.thinkingSteps?.length
        ? {
            thinkingSteps: finalizeThinkingSteps(m.thinkingSteps, "failed", now),
            thinkingDurationMs: Math.max(1, now - (m.thinkingStartedAt ?? startedAt ?? now)),
          }
        : {}),
    }));
  }

  const send = useCallback(
    (raw: string, context?: ChatTurnContext) => {
      const text = raw.trim();
      if (!text || text.length > MESSAGE_MAX_LENGTH || controller.current) return false;
      const replyId = newId();
      const sessionId = chatRef.current.sessionId || newSessionId();
      const now = Date.now();
      update((prev) => ({
        sessionId,
        messages: [
          ...prev.messages,
          {
            id: newId(),
            role: "user",
            content: text,
            status: "done",
            ...(context?.page ? { page: context.page } : {}),
            ...(context?.attachments?.length ? { attachments: context.attachments } : {}),
          },
          { id: replyId, role: "assistant", content: "", status: "streaming", thinkingStartedAt: now, thinkingSteps: [] },
        ],
      }));
      void ask(text, sessionId, replyId, context);
      return true;
    },
    [ask, update]
  );

  /** Thử lại câu trả lời lỗi: sinh lại vào chính tin đó, dùng câu hỏi ngay trước nó. */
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
        actions: undefined,
        actionStatuses: undefined,
      });
      // Hỏi lại với đúng ngữ cảnh của câu hỏi gốc, không phải trang đang mở lúc bấm "Thử lại".
      void ask(question.content, chat.sessionId, replyId, {
        page: question.page,
        attachments: question.attachments,
      });
    },
    [ask, chat.messages, chat.sessionId, patchMessage]
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(() => {
    controller.current?.abort();
    update(() => ({ sessionId: newSessionId(), messages: [] }));
  }, [update]);

  /**
   * Ghi trạng thái một thẻ hành động xuống bộ nhớ ngay lập tức. Với "sending" đây là bước GIỮ CHỖ trước khi gọi API:
   * đọc lại bộ nhớ trước, nếu thẻ đã được gửi/đang gửi ở nơi khác (tab khác, lần mở trước) thì trả false và nơi gọi
   * không được gửi nữa.
   */
  const setActionStatus = useCallback(
    (messageId: string, index: number, status: ChatActionStatus): boolean => {
      if (status === "sending") {
        const stored = readChat(key).messages.find((m) => m.id === messageId)?.actionStatuses?.[index];
        const local = chatRef.current.messages.find((m) => m.id === messageId)?.actionStatuses?.[index];
        const taken = [stored, local].find((s) => s === "sending" || s === "sent");
        if (taken) {
          if (local !== taken) {
            patchMessage(messageId, (m) => ({
              actionStatuses: (m.actions ?? []).map((_, i) => (i === index ? taken : (m.actionStatuses?.[i] ?? "pending"))),
            }));
          }
          return false;
        }
      }
      patchMessage(messageId, (m) => ({
        actionStatuses: (m.actions ?? []).map((_, i) => (i === index ? status : (m.actionStatuses?.[i] ?? "pending"))),
      }));
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, patchMessage]
  );

  return { messages: chat.messages, isSending, send, retry, stop, reset, setActionStatus };
}
