"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SELECT_CLASS_NAME } from "@/components/classes/class-schedule-field";
import { ClassSchedulePlanTable } from "@/components/teacher/class-schedule-plan-table";
import { WEEKDAY_OPTIONS } from "@/lib/class-schedule-validation";
import { vnToday } from "@/lib/class-session-paging";
import { getErrorMessage } from "@/lib/error-messages";
import {
  lessonOptions,
  patchRow,
  planEndDate,
  planStartDate,
  rowsFromProposal,
  toConfirmRequest,
  validateRows,
  validateSlots,
  type PlanRow,
} from "@/lib/schedule-plan-draft";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import {
  schedulePlanService,
  type ConfirmSchedulePlanRequest,
  type ScheduleProposal,
  type WeeklySlot,
} from "@/services/schedule-plan.service";

/** Bản lịch sẵn sàng xác nhận (null = chưa có đề xuất hoặc còn lỗi). */
export type SchedulePlanDraft = ConfirmSchedulePlanRequest | null;

const NEW_SLOT: WeeklySlot = { day_of_week: 1, start_time: "18:00", end_time: "20:00" };

/**
 * Lịch học ở form tạo lớp: ngày bắt đầu + lịch tuần -> "Xem đề xuất" (số buổi, ngày kết thúc theo số bài của khoá, buổi nào
 * bài nào) -> sửa ngày/giờ/bài từng buổi. Báo bản sẵn sàng lên form qua `onDraftChange`; form gửi khi bấm xác nhận.
 */
export function ClassSchedulePlanEditor({
  courseId,
  onDraftChange,
}: {
  courseId: string;
  onDraftChange: (draft: SchedulePlanDraft) => void;
}) {
  const fieldId = useId();
  const today = vnToday(new Date());
  const [startDate, setStartDate] = useState(today);
  const [slots, setSlots] = useState<WeeklySlot[]>([NEW_SLOT]);
  const [proposal, setProposal] = useState<ScheduleProposal | null>(null);
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slotErrors = validateSlots(slots);
  const slotsValid = slots.length > 0 && slotErrors.every((e) => e === null) && startDate >= today;
  const rowErrors = useMemo(() => validateRows(rows, startDate, today), [rows, startDate, today]);
  const lessons = useMemo(() => (proposal ? lessonOptions(proposal) : []), [proposal]);
  const ready = proposal !== null && rows.length > 0 && rowErrors.every((e) => e === null);

  useEffect(() => {
    onDraftChange(ready ? toConfirmRequest(startDate, slots, rows) : null);
  }, [ready, startDate, slots, rows, onDraftChange]);

  // Đổi ngày bắt đầu hay lịch tuần thì bản đề xuất cũ không còn đúng: phải xem đề xuất lại.
  const resetProposal = () => {
    setProposal(null);
    setRows([]);
  };
  const updateSlot = (index: number, patch: Partial<WeeklySlot>) => {
    setSlots((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
    resetProposal();
  };

  const propose = async () => {
    if (!slotsValid || loading) return;
    setLoading(true);
    setError(null);
    try {
      const p = await schedulePlanService.propose({ course_id: courseId, start_date: startDate, slots });
      setProposal(p);
      setRows(rowsFromProposal(p));
    } catch (e) {
      setError(getErrorMessage(e, "Không đề xuất được lịch"));
      resetProposal();
    } finally {
      setLoading(false);
    }
  };

  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-medium">Lịch học (không bắt buộc)</legend>
      <div className="space-y-1.5">
        <Label htmlFor={`${fieldId}-start`}>Ngày bắt đầu</Label>
        <div className="w-44">
          <Input id={`${fieldId}-start`} type="date" min={today} value={startDate}
            onChange={(e) => { setStartDate(e.target.value); resetProposal(); }} />
        </div>
        {startDate < today && <p role="alert" className="text-xs text-destructive">Ngày bắt đầu không được trước hôm nay</p>}
      </div>
      <div className="space-y-2">
        <Label>Lịch tuần</Label>
        {slots.map((slot, i) => (
          <div key={i} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {/* SELECT_CLASS_NAME có w-full: bọc trong khung rộng cố định để cả khung giờ nằm trên một dòng. */}
              <div className="w-32 shrink-0">
                <select aria-label={`Thứ của khung ${i + 1}`} value={slot.day_of_week} className={SELECT_CLASS_NAME}
                  onChange={(e) => updateSlot(i, { day_of_week: Number(e.target.value) })}>
                  {WEEKDAY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              {/* Input tự bọc trong div w-full: bọc thêm khung rộng cố định để không xuống dòng. */}
              <div className="w-28 shrink-0">
                <Input type="time" aria-label={`Giờ bắt đầu khung ${i + 1}`} value={slot.start_time}
                  onChange={(e) => updateSlot(i, { start_time: e.target.value })} />
              </div>
              <span aria-hidden="true">–</span>
              <div className="w-28 shrink-0">
                <Input type="time" aria-label={`Giờ kết thúc khung ${i + 1}`} value={slot.end_time}
                  onChange={(e) => updateSlot(i, { end_time: e.target.value })} />
              </div>
              <Button type="button" size="icon" variant="ghost" aria-label={`Xoá khung ${i + 1}`} disabled={slots.length === 1}
                onClick={() => { setSlots((prev) => prev.filter((_, j) => j !== i)); resetProposal(); }}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {slotErrors[i] && <p role="alert" className="text-xs text-destructive">{slotErrors[i]}</p>}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={slots.length >= 14}
            onClick={() => { setSlots((prev) => [...prev, { ...NEW_SLOT }]); resetProposal(); }}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Thêm khung giờ
          </Button>
          <Button type="button" size="sm" onClick={propose} disabled={!slotsValid || loading}>
            {loading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="mr-1 h-4 w-4" aria-hidden="true" />}
            {proposal ? "Đề xuất lại" : "Xem đề xuất"}
          </Button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {proposal && (
        <div className="space-y-2">
          <p className="text-sm" aria-live="polite">
            <strong>{rows.length}</strong> buổi cho <strong>{proposal.lesson_count}</strong> bài
            {" "}· từ {formatVnDateOnly(planStartDate(rows))} đến <strong>{formatVnDateOnly(planEndDate(rows))}</strong>. Sửa ngày, giờ hoặc bài từng buổi nếu cần.
          </p>
          <ClassSchedulePlanTable rows={rows} errors={rowErrors} lessons={lessons} today={today}
            onChange={(index, patch) => setRows((prev) => prev.map((r, i) => (i === index ? patchRow(r, patch) : r)))} />
        </div>
      )}
    </fieldset>
  );
}
