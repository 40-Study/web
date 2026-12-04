"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleHelp, Loader2, TriangleAlert, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { getErrorMessage } from "@/lib/error-messages";
import { startClassNowErrorMessage } from "@/lib/start-class-now";
import { normalizeRole } from "@/lib/routes";
import { showSuccess } from "@/lib/toast-helpers";
import { useAuthStore } from "@/stores/auth.store";
import { CARD, CardNote, FALLBACK_LABELS, isDefiniteFailure, type ActionCardProps } from "./ai-action-card-parts";
import { buildOperation, type OperationKind } from "./ai-action-executors";

const TEXT_MAX_LENGTH = 1000;
/** Thẻ có ô nhập do người dùng sửa trước khi xác nhận. */
const EDITABLE: Partial<Record<OperationKind, { label: string; placeholder: string }>> = {
  add_evaluation_note: { label: "Nội dung ghi chú", placeholder: "Nhập ghi chú cho giáo viên…" },
  create_leave_request: { label: "Lý do xin nghỉ", placeholder: "Nhập lý do xin nghỉ…" },
};

/**
 * Thẻ ghi dữ liệu do AI đề xuất (thêm / đổi giờ / huỷ buổi học, gia hạn bài tập, xin nghỉ, việc riêng, ghi chú đánh giá).
 * AI không tự làm: thẻ hiện tóm tắt việc sắp làm, chỉ khi bấm xác nhận web mới gọi API sẵn có, và backend vẫn tự kiểm quyền.
 * Huỷ buổi học dùng nút đỏ và hộp xác nhận thêm một bước, nêu rõ giờ của buổi.
 */
export function OperationActionCard({ action, status, onStatus }: ActionCardProps) {
  const kind = action.kind as OperationKind;
  const router = useRouter();
  const editable = EDITABLE[kind];
  const isTeacher = useAuthStore((s) => normalizeRole(s.activeRole) === "TEACHER");
  const [text, setText] = useState(() => {
    const p = action.payload ?? {};
    const seed = [action.text, p.reason, p.text, p.note].find((v) => typeof v === "string" && v.trim());
    return String(seed ?? "").slice(0, TEXT_MAX_LENGTH);
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const inFlight = useRef(false);
  const op = buildOperation(action, text);
  const label = action.label || FALLBACK_LABELS[kind];
  const isParent = useAuthStore((s) => normalizeRole(s.activeRole) === "PARENT");
  // /schedule là trang học viên: giảng viên có lịch riêng, phụ huynh không có trang lịch riêng (việc riêng hiện ở lịch của con).
  const href = action.href || (op.href === "/schedule" ? (isTeacher ? "/teacher/schedule" : isParent ? undefined : op.href) : op.href);
  const blocked = !!op.missing || (!!editable && !text.trim());

  const run = async () => {
    if (blocked || inFlight.current) return;
    inFlight.current = true;
    // Giữ chỗ "đang xử lý" xuống bộ nhớ trước khi gọi API: tải lại trang giữa chừng sẽ không làm lần hai.
    if (onStatus("sending") === false) {
      inFlight.current = false;
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await op.run();
      onStatus("sent");
      showSuccess(op.successText);
      const next = op.nextHref?.(result);
      if (next) router.push(next);
    } catch (err) {
      if (op.idempotent || isDefiniteFailure(err)) {
        onStatus("pending");
        setError(kind === "start_class_now" ? startClassNowErrorMessage(err) : getErrorMessage(err));
      } else {
        // Không nhận được câu trả lời: máy chủ có thể đã làm. Giữ "sending" để không làm trùng.
        setError("Chưa rõ thao tác đã được thực hiện hay chưa. Hãy kiểm tra trước khi thử lại.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
      setConfirming(false);
    }
  };

  if (status === "sending" && !busy) {
    return (
      <CardNote
        icon={<CircleHelp className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
        href={href}
        linkText={href ? "Mở trang để kiểm tra" : undefined}
      >
        Có thể đã thực hiện — hãy kiểm tra lại · {label}
      </CardNote>
    );
  }
  if (status === "sent") {
    return (
      <CardNote
        icon={<Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}
        href={href}
        linkText={href ? "Xem kết quả" : undefined}
      >
        {op.successText} · {label}
      </CardNote>
    );
  }
  if (status === "dismissed") {
    return (
      <li className={CARD}>
        <p className="text-xs text-muted-foreground">Đã bỏ đề xuất · {label}</p>
      </li>
    );
  }

  return (
    <li className={`${CARD} ${op.destructive ? "border-destructive/40" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        {op.destructive ? (
          <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
        ) : (
          <Wand2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        )}
        <p className="text-sm font-medium text-foreground">{op.title}</p>
        {op.destructive && <Badge variant="destructive">Huỷ buổi</Badge>}
      </div>
      {op.lines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-sm text-foreground">
          {op.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-xs text-muted-foreground">Trợ lý chỉ đề xuất. Chỉ khi bạn bấm xác nhận mới thực hiện.</p>
      {editable && (
        <Textarea
          aria-label={`${editable.label}: ${label}`}
          rows={3}
          maxLength={TEXT_MAX_LENGTH}
          value={text}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          className="mt-2 min-h-0 resize-y rounded-xl"
          placeholder={editable.placeholder}
        />
      )}
      {op.missing && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {op.missing}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onStatus("dismissed")}>
          Bỏ qua
        </Button>
        <Button
          type="button"
          size="sm"
          variant={op.destructive ? "destructive" : "default"}
          disabled={blocked || busy}
          onClick={() => (op.destructive ? setConfirming(true) : void run())}
        >
          {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {busy ? "Đang xử lý…" : op.confirmLabel}
        </Button>
      </div>
      {op.destructive && (
        <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle>Huỷ buổi học này?</AlertDialogTitle>
              <AlertDialogDescription>{op.lines.join(" · ")}. Buổi học này sẽ bị huỷ.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Giữ buổi học</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={(event) => {
                  // Giữ hộp mở trong lúc gọi API để thấy trạng thái; hộp đóng ở `finally` của run().
                  event.preventDefault();
                  void run();
                }}
              >
                {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Huỷ buổi học
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}
