"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/common/option-select";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import {
  ABSENCE_STATUS_LABEL,
  isStudentRequested,
  type AbsenceRequestStatus,
} from "@/services/absence-request.service";
import { useCancelAbsenceRequest, useChildAbsenceRequests } from "@/hooks/queries/use-absence-requests";
import { ChildSectionError } from "./child-section-error";
import { ChildAbsenceForm } from "./child-absence-form";
import { ABSENCE_STATUS_BADGE } from "./child-absence-labels";

const FILTERS: { value: AbsenceRequestStatus | ""; label: string }[] = [
  { value: "", label: "Tất cả" },
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã cho phép" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "cancelled", label: "Đã huỷ" },
];

/**
 * Tab "Xin phép vắng" (Discord #6): gửi đơn cho một buổi học của con + danh sách đơn của con (cả đơn con tự gửi, nhãn
 * "Con tự gửi"), huỷ khi còn chờ duyệt. Phụ huynh không duyệt đơn con tự gửi, giảng viên lớp duyệt.
 */
export function ChildAbsenceTab({ childId }: { childId: string }) {
  const [status, setStatus] = useState<AbsenceRequestStatus | "">("");
  const { data, isLoading, isError, refetch } = useChildAbsenceRequests(childId, { status, page_size: 50 });
  const cancel = useCancelAbsenceRequest(childId);
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <ChildAbsenceForm childId={childId} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-foreground dark:text-gray-100">Đơn đã gửi</h2>
        <div className="flex items-center gap-2">
          <Label htmlFor="child-absence-status-filter" className="text-sm font-normal text-foreground/85 dark:text-gray-300">
            Trạng thái
          </Label>
          <OptionSelect
            id="child-absence-status-filter"
            value={status}
            onValueChange={(v) => setStatus(v as AbsenceRequestStatus | "")}
            options={FILTERS}
            className="h-9 w-40"
          />
        </div>
      </div>

      {isError && data && <StaleDataNotice resourceLabel="đơn xin phép" onRetry={() => refetch()} />}
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin" aria-label="Đang tải" />
        </div>
      ) : isError && !data ? (
        <ChildSectionError label="đơn xin phép vắng" onRetry={() => refetch()} />
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground dark:text-gray-400">Chưa có đơn xin phép nào.</p>
      ) : (
        <ul className="space-y-2" data-testid="child-absence-list">
          {items.map((r) => (
            <li key={r.id} className="rounded-lg border p-3 text-sm dark:border-gray-800">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground dark:text-gray-100">
                    {r.class_name} · Buổi {r.session_number}
                  </p>
                  <p className="text-muted-foreground dark:text-gray-400">
                    {formatVnDateOnly(r.session_date)} · {r.start_time}–{r.end_time} ·{" "}
                    {isStudentRequested(r) ? "Con tự gửi" : r.parent_name ? `${r.parent_name} gửi` : "Phụ huynh gửi"} lúc{" "}
                    {formatVnDateTime(r.created_at)}
                  </p>
                </div>
                <Badge className={`rounded-full px-2 py-0.5 text-xs font-medium ${ABSENCE_STATUS_BADGE[r.status] ?? ""}`}>
                  {ABSENCE_STATUS_LABEL[r.status] ?? r.status}
                </Badge>
              </div>
              <p className="mt-2 whitespace-pre-line text-foreground dark:text-gray-200">Lý do: {r.reason}</p>
              {r.review_note && (
                <p className="mt-1 text-foreground/85 dark:text-gray-300">Giảng viên ghi chú: {r.review_note}</p>
              )}
              {/* Đơn con tự gửi: phụ huynh chỉ được báo, không huỷ (backend 403 ERR_ABSENCE_NOT_REQUESTER). */}
              {r.status === "pending" && !isStudentRequested(r) && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={cancel.isPending && cancel.variables === r.id}
                  onClick={() => cancel.mutate(r.id)}
                >
                  Huỷ đơn
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
