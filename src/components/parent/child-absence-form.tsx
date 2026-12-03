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
import { ABSENCE_REASON_MAX, absenceErrorMessage } from "@/services/absence-request.service";
import { ChildSectionError } from "./child-section-error";
import { absenceSessionLabel, buildAbsenceSessionOptions } from "./child-absence-sessions";

/** Form "Xin phép vắng": chọn một buổi sắp tới / vừa diễn ra trong tuần của con, nhập lý do, gửi. */
export function ChildAbsenceForm({ childId }: { childId: string }) {
  const schedule = useChildSchedule(childId);
  const timetable = useChildTimetable(childId);
  const create = useCreateAbsenceRequest(childId);
  const [sessionId, setSessionId] = useState("");
  const [reason, setReason] = useState("");

  const options = useMemo(
    () => buildAbsenceSessionOptions(schedule.data?.upcoming_sessions, timetable.data?.entries),
    [schedule.data, timetable.data]
  );
  const loading = schedule.isLoading || timetable.isLoading;
  const loadFailed = schedule.isError && timetable.isError;
  const trimmed = reason.trim();
  const tooLong = reason.length > ABSENCE_REASON_MAX;
  const canSubmit = !!sessionId && !!trimmed && !tooLong && !create.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    create.mutate(
      { session_id: sessionId, reason: trimmed },
      {
        onSuccess: () => {
          setSessionId("");
          setReason("");
        },
      }
    );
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
        <p className="text-sm text-muted-foreground dark:text-gray-400">Con chưa có buổi học nào sắp tới để xin phép.</p>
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
      {create.error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {absenceErrorMessage(create.error, "Chưa gửi được đơn, vui lòng thử lại.")}
        </p>
      )}
      <Button type="submit" disabled={!canSubmit}>
        {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
        Gửi đơn
      </Button>
    </form>
  );
}
