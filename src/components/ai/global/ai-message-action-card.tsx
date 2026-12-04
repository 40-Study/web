"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleHelp, Loader2, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error-messages";
import { showError, showSuccess } from "@/lib/toast-helpers";
import { conversationService } from "@/services/conversation.service";
import { CARD, CardNote, FALLBACK_LABELS, isDefiniteFailure, type ActionCardProps, type ConfirmResult } from "./ai-action-card-parts";

const MESSAGE_MAX_LENGTH = 2000;

interface Props extends ActionCardProps {
  /** Đăng ký hàm gửi để "Gửi tất cả" gọi lần lượt; trả hàm huỷ đăng ký. */
  register?: (send: () => Promise<ConfirmResult>) => () => void;
}

/**
 * Thẻ soạn tin nhắn do AI đề xuất. AI không tự gửi: nội dung sửa được, và chỉ khi người dùng bấm "Xác nhận gửi"
 * web mới gọi API nhắn tin sẵn có (mở/tạo hội thoại 1-1 rồi gửi). Backend nhắn tin vẫn tự kiểm quyền với người nhận.
 */
export function MessageActionCard({ action, status, onStatus, register }: Props) {
  const [text, setText] = useState(() => (action.text ?? "").slice(0, MESSAGE_MAX_LENGTH));
  /** Yêu cầu gửi đang chạy TRONG lần hiển thị này (khác với "sending" đọc lại từ bộ nhớ: không biết kết cục). */
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const label = action.label || FALLBACK_LABELS[action.kind];
  const content = text.trim();

  const confirm = async (): Promise<ConfirmResult> => {
    // Chặn bấm đúp trước khi React kịp vô hiệu hoá nút.
    if (!content || inFlight.current) return "skipped";
    inFlight.current = true;
    // Giữ chỗ "đang gửi" xuống bộ nhớ trước khi gọi API: tải lại trang / tab khác giữa chừng sẽ không gửi lần hai.
    if (onStatus("sending") === false) {
      inFlight.current = false;
      return "skipped";
    }
    setSending(true);
    setError("");
    try {
      let conversation;
      try {
        conversation = await conversationService.createDirect(action.recipient_user_id ?? action.target_id);
      } catch (err) {
        // Chưa có tin nào được gửi (mở hội thoại không tạo tin): cho thử lại.
        onStatus("pending");
        setError(getErrorMessage(err));
        showError("Không gửi được tin nhắn", getErrorMessage(err));
        return "failed";
      }
      setConversationId(conversation.id);
      try {
        await conversationService.sendMessage(conversation.id, { content });
      } catch (err) {
        if (isDefiniteFailure(err)) {
          onStatus("pending");
          setError(getErrorMessage(err));
          showError("Không gửi được tin nhắn", getErrorMessage(err));
        } else {
          // Không nhận được câu trả lời: máy chủ có thể đã gửi. Giữ "sending" để không gửi trùng.
          showError("Chưa rõ tin nhắn đã gửi hay chưa", "Hãy mở cuộc trò chuyện để kiểm tra trước khi gửi lại.");
        }
        return "failed";
      }
      onStatus("sent");
      showSuccess("Đã gửi tin nhắn");
      return "done";
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const latest = useRef(confirm);
  latest.current = confirm;
  useEffect(() => register?.(() => latest.current()), [register]);

  const conversationHref = conversationId
    ? `/messages?conversation=${encodeURIComponent(conversationId)}`
    : "/messages";

  if (status === "sending" && !sending) {
    return (
      <CardNote
        icon={<CircleHelp className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
        href={conversationHref}
        linkText="Mở tin nhắn để kiểm tra"
      >
        Có thể đã gửi — kiểm tra cuộc trò chuyện · {label}
      </CardNote>
    );
  }
  if (status === "sent") {
    return (
      <CardNote
        icon={<Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
        href={conversationHref}
        linkText="Mở cuộc trò chuyện"
      >
        Đã gửi tin nhắn · {label}
      </CardNote>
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
        <MessageSquareText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Trợ lý chỉ soạn giúp. Tin nhắn chỉ được gửi khi bạn bấm xác nhận.
      </p>
      <Textarea
        aria-label={`Nội dung tin nhắn: ${label}`}
        rows={3}
        maxLength={MESSAGE_MAX_LENGTH}
        value={text}
        disabled={sending}
        onChange={(e) => setText(e.target.value)}
        className="mt-2 min-h-0 resize-y rounded-xl"
        placeholder="Nhập nội dung tin nhắn…"
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => onStatus("dismissed")}>
          Huỷ
        </Button>
        <Button type="button" size="sm" disabled={!content || sending} onClick={() => void confirm()}>
          {sending ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          )}
          {sending ? "Đang gửi…" : "Xác nhận gửi"}
        </Button>
      </div>
    </li>
  );
}
