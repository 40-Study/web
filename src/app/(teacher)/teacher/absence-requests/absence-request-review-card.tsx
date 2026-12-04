"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import { ABSENCE_STATUS_LABEL, type AbsenceRequest } from "@/services/absence-request.service";
import { useReviewAbsenceRequest } from "@/hooks/queries/use-absence-requests";
import { ABSENCE_STATUS_BADGE } from "@/components/parent/child-absence-labels";
import { Label } from "@/components/ui/label";

const NOTE_MAX = 1000;

/** Một đơn xin phép vắng phía giảng viên: thông tin buổi + lý do, ghi chú tuỳ chọn, Cho phép / Từ chối khi còn chờ. */
export function AbsenceRequestReviewCard({ request: r }: { request: AbsenceRequest }) {
  const review = useReviewAbsenceRequest();
  const [note, setNote] = useState("");
  const busy = review.isPending;
  const decide = (decision: "approve" | "reject") =>
    review.mutate({ requestId: r.id, decision, note, sessionId: r.session_id });

  return (
    <li className="rounded-lg border bg-card p-4 text-sm dark:border-gray-800 dark:bg-gray-950">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-foreground dark:text-gray-100">
            {r.student_name} · {r.class_name} · Buổi {r.session_number}
          </p>
          <p className="text-muted-foreground dark:text-gray-400">
            {formatVnDateOnly(r.session_date)} · {r.start_time}–{r.end_time} · Phụ huynh {r.parent_name} gửi lúc{" "}
            {formatVnDateTime(r.created_at)}
          </p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ABSENCE_STATUS_BADGE[r.status] ?? ""}`}>
          {ABSENCE_STATUS_LABEL[r.status] ?? r.status}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-foreground dark:text-gray-200">Lý do: {r.reason}</p>
      {r.review_note && <p className="mt-1 text-foreground/85 dark:text-gray-300">Ghi chú: {r.review_note}</p>}

      {r.status === "pending" && (
        <div className="mt-3 space-y-2">
          <Label className="block text-foreground/85 dark:text-gray-300">
            Ghi chú cho phụ huynh (tuỳ chọn)
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={NOTE_MAX}
              rows={2}
              className="mt-1 min-h-0 px-2 py-1.5 resize-y"
            />
          </Label>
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
