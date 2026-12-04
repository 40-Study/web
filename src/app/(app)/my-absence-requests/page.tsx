"use client";

import { useMemo, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { OptionSelect } from "@/components/common/option-select";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { AbsenceWarningDialog } from "@/components/absence/absence-warning-dialog";
import { useAbsenceSubmit } from "@/components/absence/use-absence-submit";
import { ABSENCE_STATUS_BADGE } from "@/components/parent/child-absence-labels";
import { absenceSessionLabel, requestableAbsenceSessions } from "@/components/parent/child-absence-sessions";
import {
  useCancelMyAbsenceRequest,
  useCreateMyAbsenceRequest,
  useMyAbsenceRequests,
} from "@/hooks/queries/use-absence-requests";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { vnToday } from "@/lib/class-session-paging";
import { formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import {
  ABSENCE_REASON_MAX,
  ABSENCE_STATUS_LABEL,
  absenceErrorMessage,
  absenceRequestService,
  isStudentRequested,
} from "@/services/absence-request.service";

/** Khoảng ngày lấy buổi học để chọn (backend /me/timetable cho tối đa 120 ngày). */
const LOOKAHEAD_DAYS = 60;

function rangeFromToday(now: Date) {
  const from = vnToday(now);
  const to = new Date(`${from}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + LOOKAHEAD_DAYS);
  return { from, to: to.toISOString().slice(0, 10) };
}

/**
 * "Xin nghỉ" của học sinh: chọn một buổi CHƯA bắt đầu của lớp đang học, nhập lý do, xem cảnh báo nghỉ nhiều (xác nhận nếu
 * có), gửi. Phụ huynh (nếu có) chỉ được báo; giảng viên lớp duyệt. Danh sách đơn của mình (cả đơn phụ huynh gửi), huỷ đơn
 * mình gửi khi còn chờ duyệt.
 */
export default function MyAbsenceRequestsPage() {
  const range = useMemo(() => rangeFromToday(new Date()), []);
  const timetable = useMyTimetableEntries(range);
  const create = useCreateMyAbsenceRequest();
  const cancel = useCancelMyAbsenceRequest();
  const list = useMyAbsenceRequests({ page_size: 50 });
  const [sessionId, setSessionId] = useState("");
  const [reason, setReason] = useState("");
  const flow = useAbsenceSubmit({
    preview: (id) => absenceRequestService.previewForStudent(id),
    create: (body) => create.mutateAsync(body),
    onCreated: () => {
      setSessionId("");
      setReason("");
    },
  });

  // Buổi đã có đơn chờ duyệt/đã cho phép (của mình hoặc phụ huynh gửi) không hiện lại: gửi nữa chỉ nhận 409 trùng đơn.
  const options = useMemo(() => {
    const taken = new Set(
      (list.data?.items ?? []).filter((r) => r.status === "pending" || r.status === "approved").map((r) => r.session_id)
    );
    return requestableAbsenceSessions(undefined, timetable.data?.entries).filter((o) => !taken.has(o.id));
  }, [timetable.data, list.data]);
  const trimmed = reason.trim();
  const busy = create.isPending || flow.checking;
  const canSubmit = !!sessionId && !!trimmed && reason.length <= ABSENCE_REASON_MAX && !busy;
  const items = list.data?.items ?? [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canSubmit) void flow.submit({ session_id: sessionId, reason: trimmed });
  };

  return (
    <div className="page-shell page-shell-narrow">
      <PageHeader
        title="Xin nghỉ"
        description="Xin phép vắng một buổi học trước giờ bắt đầu. Giảng viên lớp sẽ duyệt; phụ huynh được báo nếu đã liên kết."
      />

      <form onSubmit={submit} className="space-y-3 rounded-lg border border-border p-4" aria-label="Gửi đơn xin nghỉ">
        {timetable.isError && timetable.data && (
          <StaleDataNotice resourceLabel="lịch học" onRetry={() => timetable.refetch()} />
        )}
        {timetable.isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin" role="status" aria-label="Đang tải buổi học" />
          </div>
        ) : timetable.isError && !timetable.data ? (
          <QueryState isError error={timetable.error} onRetry={() => timetable.refetch()}>
            {null}
          </QueryState>
        ) : options.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Bạn chưa có buổi học nào sắp tới trong {LOOKAHEAD_DAYS} ngày để xin nghỉ.
          </p>
        ) : (
          <div className="space-y-1">
            <Label htmlFor="my-absence-session" className="text-sm font-normal text-foreground/85">
              Buổi học
            </Label>
            <OptionSelect
              id="my-absence-session"
              value={sessionId}
              onValueChange={setSessionId}
              placeholder="Chọn buổi học"
              options={options.map((o) => ({ value: o.id, label: absenceSessionLabel(o) }))}
            />
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="my-absence-reason" className="text-sm font-normal text-foreground/85">
            Lý do
          </Label>
          <Textarea
            id="my-absence-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={ABSENCE_REASON_MAX}
            placeholder="Ví dụ: Em bị sốt, xin nghỉ buổi này."
          />
        </div>
        <p className="text-right text-xs text-muted-foreground">
          {reason.length}/{ABSENCE_REASON_MAX}
        </p>
        {!!flow.error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {absenceErrorMessage(flow.error, "Chưa gửi được đơn, vui lòng thử lại.")}
          </p>
        )}
        <Button type="submit" disabled={!canSubmit} aria-busy={busy}>
          {busy ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          Gửi đơn
        </Button>
        <span role="status" aria-live="polite" className="sr-only">
          {busy ? "Đang gửi đơn…" : ""}
        </span>
      </form>

      <AbsenceWarningDialog
        stats={flow.warningStats}
        subject="em"
        pending={create.isPending}
        onConfirm={() => void flow.confirm()}
        onCancel={flow.dismiss}
      />

      <h2 className="text-base font-semibold mt-8 text-foreground">Đơn của bạn</h2>
      {list.isError && list.data && <StaleDataNotice resourceLabel="đơn xin nghỉ" onRetry={() => list.refetch()} />}
      {list.isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin" role="status" aria-label="Đang tải đơn xin nghỉ" />
        </div>
      ) : list.isError && !list.data ? (
        <QueryState isError error={list.error} onRetry={() => list.refetch()}>
          {null}
        </QueryState>
      ) : items.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">Bạn chưa gửi đơn xin nghỉ nào.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border border-y border-border" data-testid="my-absence-list">
          {items.map((r) => (
            <li key={r.id} className="py-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {r.class_name} · Buổi {r.session_number}
                  </p>
                  <p className="text-muted-foreground">
                    {formatVnDateOnly(r.session_date)} · {r.start_time}–{r.end_time} ·{" "}
                    {isStudentRequested(r) ? "Bạn gửi" : "Phụ huynh gửi"} lúc {formatVnDateTime(r.created_at)}
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ABSENCE_STATUS_BADGE[r.status] ?? ""}`}>
                  {ABSENCE_STATUS_LABEL[r.status] ?? r.status}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-line text-foreground">Lý do: {r.reason}</p>
              {r.review_note && <p className="mt-1 text-foreground/85">Giảng viên ghi chú: {r.review_note}</p>}
              {r.status === "pending" && isStudentRequested(r) && (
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
