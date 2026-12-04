"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, CircleHelp, ClipboardCheck, Loader2, X } from "lucide-react";
import { ApiError } from "@/lib/errors";
import { useReviewAbsenceRequest } from "@/hooks/queries/use-absence-requests";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";

const NOTE_MAX_LENGTH = 1000;
const PAGE = "/teacher/absence-requests";
const CARD = "rounded-2xl border border-border bg-card p-3 shadow-xs";
const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";

interface Props {
  action: AiChatAction;
  status: ChatActionStatus;
  /** Ghi trạng thái xuống bộ nhớ ngay. Với "sending": false = thẻ đã được xử lý ở nơi khác, không được gửi nữa. */
  onStatus: (status: ChatActionStatus) => boolean | void;
}

const isDefiniteFailure = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408;

/**
 * Thẻ duyệt / từ chối đơn xin nghỉ do AI đề xuất. AI không tự quyết định: chỉ khi giảng viên bấm xác nhận, web mới gọi
 * API duyệt đơn sẵn có (backend kiểm lại giảng viên có quyền điểm danh lớp của buổi đó). Lỗi đã được báo bằng toast ở hook.
 */
export function AbsenceDecisionCard({ action, status, onStatus }: Props) {
  const approve = action.kind === "approve_absence_request";
  const verb = approve ? "duyệt" : "từ chối";
  const review = useReviewAbsenceRequest();
  const [note, setNote] = useState(() => (action.text ?? "").slice(0, NOTE_MAX_LENGTH));
  const [sending, setSending] = useState(false);
  const [missingReason, setMissingReason] = useState(false);
  const inFlight = useRef(false);
  const label = action.label || (approve ? "Duyệt đơn xin nghỉ" : "Từ chối đơn xin nghỉ");

  const confirm = async () => {
    if (inFlight.current) return;
    // Từ chối bắt buộc có lý do (backend trả 400 nếu thiếu): chặn trước khi giữ chỗ "đang xử lý".
    if (!approve && note.trim() === "") {
      setMissingReason(true);
      return;
    }
    inFlight.current = true;
    // Giữ chỗ "đang xử lý" trước khi gọi API: tải lại trang giữa chừng sẽ không xử lý lần hai.
    if (onStatus("sending") === false) {
      inFlight.current = false;
      return;
    }
    setSending(true);
    try {
      await review.mutateAsync({ requestId: action.target_id, decision: approve ? "approve" : "reject", note, sessionId: "" });
      onStatus("sent");
    } catch (error) {
      // Máy chủ từ chối dứt khoát: chưa đổi gì, cho thử lại. Mất mạng/hết giờ: chưa rõ, giữ "sending" để không xử lý trùng.
      if (isDefiniteFailure(error)) onStatus("pending");
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  if (status === "sending" && !sending) {
    return (
      <li className={CARD}>
        <p className="flex items-center gap-1.5 text-sm text-foreground">
          <CircleHelp className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          Có thể đã {verb} — kiểm tra trang đơn xin nghỉ · {label}
        </p>
        <Link href={PAGE} className={`mt-1 inline-flex items-center gap-1 rounded-md text-xs font-medium text-blue-700 hover:underline ${RING}`}>
          Mở trang đơn xin nghỉ
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </li>
    );
  }
  if (status === "sent") {
    return (
      <li className={CARD}>
        <p className="flex items-center gap-1.5 text-sm text-foreground">
          <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          Đã {verb} đơn · {label}
        </p>
        <Link href={PAGE} className={`mt-1 inline-flex items-center gap-1 rounded-md text-xs font-medium text-blue-700 hover:underline ${RING}`}>
          Mở trang đơn xin nghỉ
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </li>
    );
  }
  if (status === "dismissed") {
    return (
      <li className={CARD}>
        <p className="text-xs text-muted-foreground">Đã huỷ đề xuất · {label}</p>
      </li>
    );
  }

  return (
    <li className={CARD}>
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">Trợ lý chỉ đề xuất. Đơn chỉ được xử lý khi bạn bấm xác nhận.</p>
      <Textarea
        aria-label={`Ghi chú gửi kèm: ${label}`}
        rows={2}
        maxLength={NOTE_MAX_LENGTH}
        value={note}
        disabled={sending}
        onChange={(e) => {
          setNote(e.target.value);
          if (e.target.value.trim() !== "") setMissingReason(false);
        }}
        aria-invalid={missingReason || undefined}
        className="mt-2 min-h-0 resize-y rounded-xl"
        placeholder={approve ? "Ghi chú cho phụ huynh (không bắt buộc)…" : "Lý do từ chối (bắt buộc)…"}
      />
      {missingReason && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          Vui lòng nhập lý do từ chối để học sinh và phụ huynh biết.
        </p>
      )}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => onStatus("dismissed")}>
          Huỷ
        </Button>
        <Button
          type="button"
          size="sm"
          variant={approve ? "default" : "destructive"}
          disabled={sending}
          onClick={() => void confirm()}
        >
          {sending ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : approve ? (
            <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <X className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          )}
          {sending ? "Đang xử lý…" : approve ? "Xác nhận duyệt" : "Xác nhận từ chối"}
        </Button>
      </div>
    </li>
  );
}
