"use client";

import { useMemo, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/common/option-select";
import { Textarea } from "@/components/ui/textarea";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useChildSchedule, useChildTimetable } from "@/hooks/queries/use-parent-dashboard";
import { useCreateAbsenceRequest } from "@/hooks/queries/use-absence-requests";
import { ABSENCE_REASON_MAX, absenceErrorMessage, absenceRequestService } from "@/services/absence-request.service";
import { AbsenceWarningDialog } from "@/components/absence/absence-warning-dialog";
import { useAbsenceSubmit } from "@/components/absence/use-absence-submit";
import { ChildSectionError } from "./child-section-error";
import { absenceSessionLabel, requestableAbsenceSessions } from "./child-absence-sessions";

/**
 * Form "Xin phép vắng": chọn một buổi CHƯA bắt đầu của con, nhập lý do, gửi. Trước khi gửi xem cảnh báo nghỉ nhiều; có cảnh
 * báo thì hỏi xác nhận (không chặn).
 */
export function ChildAbsenceForm({ childId }: { childId: string }) {
  const schedule = useChildSchedule(childId);
  const timetable = useChildTimetable(childId);
  const create = useCreateAbsenceRequest(childId);
  const [sessionId, setSessionId] = useState("");
  const [reason, setReason] = useState("");
  const flow = useAbsenceSubmit({
    preview: (id) => absenceRequestService.previewForChild(childId, id),
    create: (body) => create.mutateAsync(body),
    onCreated: () => {
      setSessionId("");
      setReason("");
    },
  });

  const options = useMemo(
    () => requestableAbsenceSessions(schedule.data?.upcoming_sessions, timetable.data?.entries),
    [schedule.data, timetable.data]
  );
  const loading = schedule.isLoading || timetable.isLoading;
  const loadFailed = schedule.isError && timetable.isError;
  const trimmed = reason.trim();
  const tooLong = reason.length > ABSENCE_REASON_MAX;
  const busy = create.isPending || flow.checking;
  const canSubmit = !!sessionId && !!trimmed && !tooLong && !busy;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    void flow.submit({ session_id: sessionId, reason: trimmed });
  };

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin" aria-label="Đang tải buổi học" />
      </div>
    );
  }
  if (loadFailed && options.length === 0) {
    return <ChildSectionError label="buổi học của con" onRetry={() => Promise.all([schedule.refetch(), timetable.refetch()])} />;
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-4 dark:border-gray-800" aria-label="Gửi đơn xin phép vắng">
      {(schedule.isError || timetable.isError) && (
        <StaleDataNotice resourceLabel="lịch học của con" onRetry={() => Promise.all([schedule.refetch(), timetable.refetch()])} />
      )}
      <h2 className="font-semibold text-foreground dark:text-gray-100">Xin phép vắng</h2>
      {options.length === 0 ? (
        <p className="text-sm text-muted-foreground dark:text-gray-400">Con chưa có buổi học nào sắp tới để xin phép (chỉ xin được trước giờ học).</p>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="child-absence-session" className="text-sm font-normal text-foreground/85 dark:text-gray-300">
            Buổi học
          </Label>
          <OptionSelect
            id="child-absence-session"
            value={sessionId}
            onValueChange={setSessionId}
            placeholder="Chọn buổi học"
            options={options.map((o) => ({ value: o.id, label: absenceSessionLabel(o) }))}
          />
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor="child-absence-reason" className="text-sm font-normal text-foreground/85 dark:text-gray-300">
          Lý do
        </Label>
        <Textarea
          id="child-absence-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={ABSENCE_REASON_MAX}
          placeholder="Ví dụ: Con bị sốt, xin nghỉ buổi này."
        />
      </div>
      <p className="text-right text-xs text-muted-foreground dark:text-gray-400">
        {reason.length}/{ABSENCE_REASON_MAX}
      </p>
      {!!flow.error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {absenceErrorMessage(flow.error, "Chưa gửi được đơn, vui lòng thử lại.")}
        </p>
      )}
      <Button type="submit" disabled={!canSubmit}>
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
        Gửi đơn
      </Button>
      <AbsenceWarningDialog
        stats={flow.warningStats}
        subject="con"
        pending={create.isPending}
        onConfirm={() => void flow.confirm()}
        onCancel={flow.dismiss}
      />
    </form>
  );
}
