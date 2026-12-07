"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarPlus, Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ClassScheduleSlotsField } from "@/components/teacher/class-schedule-slots-field";
import { ClassSchedulePlanTable } from "@/components/teacher/class-schedule-plan-table";
import { vnNowTime, vnToday } from "@/lib/class-session-paging";
import { getErrorMessage } from "@/lib/error-messages";
import {
  appendRow,
  lessonOptions,
  patchRow,
  planEndDate,
  planStartDate,
  rowsFromProposal,
  toConfirmRequest,
  validateRows,
  validateSlots,
  type PlanDraftState,
  type PlanRow,
} from "@/lib/schedule-plan-draft";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import { schedulePlanService, type ScheduleProposal, type WeeklySlot } from "@/services/schedule-plan.service";

const NEW_SLOT: WeeklySlot = { day_of_week: 1, start_time: "18:00", end_time: "20:00" };

/** Lỗi backend trả khi xác nhận: `index` là buổi bị từ chối (theo thứ tự đang gửi), nếu có. */
export interface PlanServerError {
  index?: number;
  message: string;
}

/**
 * Lịch theo khung chương trình: ngày bắt đầu + lịch tuần -> "Xem đề xuất" (số buổi, ngày kết thúc theo số bài, buổi nào bài nào) ->
 * sửa ngày/giờ/bài, thêm/xoá buổi. `target` là khoá (lớp đang tạo: kiểm trùng lịch dạy của chính người tạo) hoặc lớp đã có. Báo trạng
 * thái bản lịch lên nơi dùng qua `onStateChange`; nơi dùng gửi xác nhận và trả lỗi về qua `serverError`.
 */
export function ClassSchedulePlanEditor({
  target,
  onStateChange,
  serverError,
  disabled = false,
}: {
  target: { courseId: string } | { classId: string };
  onStateChange: (state: PlanDraftState) => void;
  serverError?: PlanServerError | null;
  disabled?: boolean;
}) {
  const fieldId = useId();
  const now = new Date();
  const today = vnToday(now);
  const nowTime = vnNowTime(now);
  const [startDate, setStartDate] = useState(today);
  const [slots, setSlots] = useState<WeeklySlot[]>([NEW_SLOT]);
  const [proposal, setProposal] = useState<ScheduleProposal | null>(null);
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextKey = useRef(0);

  const slotErrors = validateSlots(slots);
  const slotsValid = slots.length > 0 && slotErrors.every((e) => e === null) && startDate >= today;
  const localErrors = useMemo(() => validateRows(rows, startDate, today, nowTime), [rows, startDate, today, nowTime]);
  // Lỗi backend chỉ đè lên dòng chưa có lỗi tại chỗ.
  const rowErrors = localErrors.map((e, i) => e ?? (serverError?.index === i ? serverError.message : null));
  const errorCount = localErrors.filter(Boolean).length;
  const lessons = useMemo(() => (proposal ? lessonOptions(proposal) : []), [proposal]);

  useEffect(() => {
    if (!proposal) onStateChange({ status: "none" });
    else if (rows.length === 0 || errorCount > 0) onStateChange({ status: "invalid", errorCount: Math.max(errorCount, 1) });
    else onStateChange({ status: "ready", request: toConfirmRequest(startDate, slots, rows) });
  }, [proposal, rows, errorCount, startDate, slots, onStateChange]);

  // Đổi ngày bắt đầu hay lịch tuần thì bản đề xuất cũ không còn đúng: phải xem đề xuất lại.
  const resetProposal = () => {
    setProposal(null);
    setRows([]);
  };
  const changeSlots = (next: WeeklySlot[]) => {
    setSlots(next);
    resetProposal();
  };

  const propose = async () => {
    if (!slotsValid || loading) return;
    setLoading(true);
    setError(null);
    try {
      const req = { ...("courseId" in target ? { course_id: target.courseId } : { class_id: target.classId }), start_date: startDate, slots };
      const p = await schedulePlanService.propose(req);
      setProposal(p);
      setRows(rowsFromProposal(p));
    } catch (e) {
      setError(getErrorMessage(e, "Không đề xuất được lịch"));
      resetProposal();
    } finally {
      setLoading(false);
    }
  };

  const updateRow = (index: number, patch: Partial<PlanRow>) => setRows((prev) => prev.map((r, i) => (i === index ? patchRow(r, patch) : r)));
  const removeRow = (index: number) => setRows((prev) => prev.filter((_, i) => i !== index));
  const addRow = () => setRows((prev) => [...prev, appendRow(prev, `n${nextKey.current++}`, startDate)]);

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">Lịch học theo khung chương trình</legend>
      <div className="space-y-1.5">
        <Label htmlFor={`${fieldId}-start`}>Ngày bắt đầu</Label>
        <div className="w-44">
          <Input id={`${fieldId}-start`} type="date" min={today} value={startDate} aria-invalid={startDate < today}
            onChange={(e) => { setStartDate(e.target.value); resetProposal(); }} />
        </div>
        {startDate < today && <p className="text-xs text-destructive">Ngày bắt đầu không được trước hôm nay</p>}
      </div>
      <ClassScheduleSlotsField slots={slots} errors={slotErrors} onChange={changeSlots} newSlot={NEW_SLOT} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={propose} disabled={!slotsValid || loading}>
          {loading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="mr-1 h-4 w-4" aria-hidden="true" />}
          {proposal ? "Đề xuất lại" : "Xem đề xuất"}
        </Button>
        {proposal && (
          <Button type="button" size="sm" variant="ghost" onClick={resetProposal}>
            <X className="mr-1 h-4 w-4" aria-hidden="true" /> Bỏ lịch
          </Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {proposal && (
        <div className="space-y-2">
          <p className="text-sm">
            <strong>{rows.length}</strong> buổi cho <strong>{proposal.lesson_count}</strong> bài
            {rows.length > 0 && <> · từ {formatVnDateOnly(planStartDate(rows))} đến <strong>{formatVnDateOnly(planEndDate(rows))}</strong></>}.
            Sửa ngày, giờ, bài hoặc thêm/xoá buổi nếu cần.
          </p>
          {/* Một vùng thông báo cho cả bảng, không đọc từng dòng lỗi. */}
          <p aria-live="polite" className={errorCount > 0 || serverError ? "text-sm text-destructive" : "sr-only"}>
            {errorCount > 0 ? `Còn ${errorCount} buổi cần sửa trước khi xác nhận.` : serverError ? serverError.message : ""}
          </p>
          <ClassSchedulePlanTable rows={rows} errors={rowErrors} lessons={lessons} today={today} onChange={updateRow} onRemove={removeRow} />
          <Button type="button" size="sm" variant="outline" onClick={addRow} disabled={rows.length >= 500}>
            <CalendarPlus className="mr-1 h-4 w-4" aria-hidden="true" /> Thêm buổi
          </Button>
        </div>
      )}
    </fieldset>
  );
}
