"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Loader2, MessageSquareText, Send } from "lucide-react";
import { getErrorMessage } from "@/lib/error-messages";
import { showError, showSuccess } from "@/lib/toast-helpers";
import type { AiChatAction } from "@/services/ai.service";
import { conversationService } from "@/services/conversation.service";
import type { ChatActionStatus } from "../chat-storage";

const MESSAGE_MAX_LENGTH = 2000;

const FALLBACK_LABELS: Record<AiChatAction["kind"], string> = {
  message_teacher: "Nhắn cho giáo viên",
  message_child: "Nhắn cho con",
  open_course: "Mở khoá học",
  open_lesson: "Mở bài học",
};

interface CardProps {
  action: AiChatAction;
  status: ChatActionStatus;
  onStatus: (status: ChatActionStatus) => void;
}

const CARD = "rounded-2xl border border-border bg-card p-3 shadow-xs";
const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

/**
 * Thẻ soạn tin nhắn do AI đề xuất. AI không tự gửi: nội dung sửa được, và chỉ khi người dùng bấm "Xác nhận gửi"
 * web mới gọi API nhắn tin sẵn có (mở/tạo hội thoại 1-1 rồi gửi). Backend nhắn tin vẫn tự kiểm quyền với người nhận.
 */
function MessageActionCard({ action, status, onStatus }: CardProps) {
  const [text, setText] = useState(action.text ?? "");
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const label = action.label || FALLBACK_LABELS[action.kind];
  const content = text.trim();

  const confirm = async () => {
    if (!content || sending) return;
    setSending(true);
    try {
      const conversation = await conversationService.createDirect(action.recipient_user_id ?? action.target_id);
      await conversationService.sendMessage(conversation.id, { content });
      setConversationId(conversation.id);
      onStatus("sent");
      showSuccess("Đã gửi tin nhắn");
    } catch (error) {
      showError("Không gửi được tin nhắn", getErrorMessage(error));
    } finally {
      setSending(false);
    }
  };

  if (status === "sent") {
    return (
      <li className={CARD}>
        <p className="flex items-center gap-1.5 text-sm text-foreground">
          <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          Đã gửi tin nhắn · {label}
        </p>
        <Link
          href={conversationId ? `/messages?conversation=${encodeURIComponent(conversationId)}` : "/messages"}
          className={`mt-1 inline-flex items-center gap-1 rounded-md text-xs font-medium text-blue-700 hover:underline ${RING}`}
        >
          Mở cuộc trò chuyện
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </li>
    );
  }
  if (status === "dismissed") {
    return (
      <li className={CARD}>
        <p className="text-xs text-muted-foreground">Đã huỷ đề xuất nhắn tin · {label}</p>
      </li>
    );
  }

  return (
    <li className={CARD}>
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <MessageSquareText className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Trợ lý chỉ soạn giúp. Tin nhắn chỉ được gửi khi bạn bấm xác nhận.
      </p>
      <textarea
        aria-label={`Nội dung tin nhắn: ${label}`}
        rows={3}
        maxLength={MESSAGE_MAX_LENGTH}
        value={text}
        disabled={sending}
        onChange={(e) => setText(e.target.value)}
        className="mt-2 w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60"
        placeholder="Nhập nội dung tin nhắn…"
      />
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={sending}
          onClick={() => onStatus("dismissed")}
          className={`inline-flex h-9 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 ${RING}`}
        >
          Huỷ
        </button>
        <button
          type="button"
          disabled={!content || sending}
          onClick={() => void confirm()}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 ${RING}`}
        >
          {sending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {sending ? "Đang gửi…" : "Xác nhận gửi"}
        </button>
      </div>
    </li>
  );
}

/** Thẻ điều hướng: chỉ là liên kết nội bộ tới khoá học/bài học, không thay đổi dữ liệu. */
function OpenActionCard({ action }: { action: AiChatAction }) {
  if (!action.href) return null;
  return (
    <li>
      <Link
        href={action.href}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium text-blue-700 shadow-xs transition-colors hover:bg-muted ${RING}`}
      >
        <span className="truncate">{action.label || FALLBACK_LABELS[action.kind]}</span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </li>
  );
}

interface Props {
  actions: AiChatAction[];
  statuses?: ChatActionStatus[];
  onStatus: (index: number, status: ChatActionStatus) => void;
}

/** Các thẻ hành động AI đề xuất dưới câu trả lời. */
export function AiActionCards({ actions, statuses, onStatus }: Props) {
  if (actions.length === 0) return null;
  return (
    <ul aria-label="Hành động được đề xuất" className="mt-3 space-y-2">
      {actions.map((action, index) =>
        action.kind === "open_course" || action.kind === "open_lesson" ? (
          <OpenActionCard key={`${action.kind}:${action.target_id}:${index}`} action={action} />
        ) : (
          <MessageActionCard
            key={`${action.kind}:${action.target_id}:${index}`}
            action={action}
            status={statuses?.[index] ?? "pending"}
            onStatus={(status) => onStatus(index, status)}
          />
        )
      )}
    </ul>
  );
}
