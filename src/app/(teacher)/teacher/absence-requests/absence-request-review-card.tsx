"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import { ABSENCE_STATUS_LABEL, isStudentRequested, type AbsenceRequest } from "@/services/absence-request.service";
import { absenceStatsSummary } from "@/components/absence/absence-warning-dialog";
import { useReviewAbsenceRequest } from "@/hooks/queries/use-absence-requests";
import { ABSENCE_STATUS_BADGE } from "@/components/parent/child-absence-labels";
import { Label } from "@/components/ui/label";

const NOTE_MAX = 1000;

/** "Học sinh tự gửi" / "Phụ huynh <tên> gửi" (đơn cũ không có requester_role là phụ huynh gửi). */
export function absenceSenderLabel(r: Pick<AbsenceRequest, "requester_role" | "parent_name" | "requester_name">): string {
  if (isStudentRequested(r)) return "Học sinh tự gửi";
  const name = r.parent_name || r.requester_name;
  return name ? `Phụ huynh ${name} gửi` : "Phụ huynh gửi";
}

/**
 * Một đơn xin phép vắng phía giảng viên: thông tin buổi + người gửi (phụ huynh hay học sinh tự gửi) + lý do, thống kê vắng
 * của học sinh tính cả buổi này (cảnh báo nghỉ nhiều), ghi chú (tuỳ chọn khi cho phép, BẮT BUỘC khi từ chối để học sinh và
 * phụ huynh biết lý do), Cho phép / Từ chối khi còn chờ.
 */
export function AbsenceRequestReviewCard({ request: r }: { request: AbsenceRequest }) {
  const review = useReviewAbsenceRequest();
  const [note, setNote] = useState("");
  const [missingReason, setMissingReason] = useState(false);
  const busy = review.isPending;
  const decide = (decision: "approve" | "reject") => {
    // Backend trả 400 ERR_VALIDATION khi từ chối không có lý do: chặn ngay ở web, không gửi.
    if (decision === "reject" && note.trim() === "") {
      setMissingReason(true);
      return;
    }
    setMissingReason(false);
    review.mutate({ requestId: r.id, decision, note, sessionId: r.session_id });
  };

  return (
    <li className="rounded-lg border bg-card p-4 text-sm dark:border-gray-800 dark:bg-gray-950">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground dark:text-gray-100">
            {r.student_name} · {r.class_name} · Buổi {r.session_number}
          </p>
          <p className="text-muted-foreground dark:text-gray-400">
            {formatVnDateOnly(r.session_date)} · {r.start_time}–{r.end_time} ·{" "}
            {absenceSenderLabel(r)} lúc{" "}
            {formatVnDateTime(r.created_at)}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ABSENCE_STATUS_BADGE[r.status] ?? ""}`}>
          {ABSENCE_STATUS_LABEL[r.status] ?? r.status}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-foreground dark:text-gray-200">Lý do: {r.reason}</p>
      {r.status === "pending" && r.absence_stats && (
        <div className="mt-2" data-testid="absence-stats">
          <p className="text-muted-foreground dark:text-gray-400">{absenceStatsSummary(r.absence_stats)}</p>
          {r.absence_stats.warnings.length > 0 && (
            <ul className="mt-1 text-amber-800 dark:text-amber-300">
              {r.absence_stats.warnings.map((w) => (
                <li key={w.code}>Cảnh báo: {w.message}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {r.review_note && <p className="mt-1 text-foreground/85 dark:text-gray-300">Ghi chú: {r.review_note}</p>}

      {r.status === "pending" && (
        <div className="mt-3 space-y-2">
          <Label className="block text-foreground/85 dark:text-gray-300">
            {isStudentRequested(r)
              ? "Ghi chú cho học sinh và phụ huynh (tuỳ chọn khi cho phép, bắt buộc khi từ chối)"
              : "Ghi chú cho phụ huynh (tuỳ chọn khi cho phép, bắt buộc khi từ chối)"}
            <Textarea
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (e.target.value.trim() !== "") setMissingReason(false);
              }}
              maxLength={NOTE_MAX}
              rows={2}
              aria-invalid={missingReason || undefined}
              className="mt-1 min-h-0 px-2 py-1.5 resize-y"
            />
          </Label>
          {missingReason && (
            <p role="alert" className="text-sm text-destructive">
              Vui lòng nhập lý do từ chối để học sinh và phụ huynh biết.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => decide("approve")} disabled={busy}>
              {busy && review.variables?.decision === "approve" ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Check className="mr-1 h-4 w-4" />
              )}
              Cho phép vắng
            </Button>
            <Button size="sm" variant="outline" onClick={() => decide("reject")} disabled={busy}>
              {busy && review.variables?.decision === "reject" ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <X className="mr-1 h-4 w-4" />
              )}
              Từ chối
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
