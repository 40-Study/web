"use client";

import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SELECT_CLASS_NAME } from "@/components/classes/class-schedule-field";
import { WEEKDAY_OPTIONS } from "@/lib/class-schedule-validation";
import type { WeeklySlot } from "@/services/schedule-plan.service";

/** Tối đa số khung giờ một tuần (khớp backend: slots 1..14). */
export const MAX_WEEKLY_SLOTS = 14;

/** Lịch tuần: các khung (thứ, giờ bắt đầu, giờ kết thúc), thêm/xoá khung. Mỗi khung là một nhóm có tên để trình đọc màn hình đọc đúng. */
export function ClassScheduleSlotsField({
  slots,
  errors,
  onChange,
  newSlot,
}: {
  slots: WeeklySlot[];
  errors: (string | null)[];
  onChange: (next: WeeklySlot[]) => void;
  newSlot: WeeklySlot;
}) {
  const baseId = useId();
  const update = (index: number, patch: Partial<WeeklySlot>) => onChange(slots.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">Lịch tuần</legend>
      {slots.map((slot, i) => {
        const errorId = `${baseId}-slot-${i}-error`;
        const describedBy = errors[i] ? errorId : undefined;
        return (
          <div key={i} role="group" aria-label={`Khung giờ ${i + 1}`} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {/* SELECT_CLASS_NAME và Input đều rộng hết dòng: bọc trong khung rộng cố định để cả khung giờ nằm trên một dòng. */}
              <div className="w-32 shrink-0">
                <select aria-label={`Thứ của khung ${i + 1}`} value={slot.day_of_week} className={SELECT_CLASS_NAME}
                  onChange={(e) => update(i, { day_of_week: Number(e.target.value) })}>
                  {WEEKDAY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="w-28 shrink-0">
                <Input type="time" aria-label={`Giờ bắt đầu khung ${i + 1}`} value={slot.start_time} aria-invalid={Boolean(errors[i])}
                  aria-describedby={describedBy} onChange={(e) => update(i, { start_time: e.target.value })} />
              </div>
              <span aria-hidden="true">–</span>
              <div className="w-28 shrink-0">
                <Input type="time" aria-label={`Giờ kết thúc khung ${i + 1}`} value={slot.end_time} aria-invalid={Boolean(errors[i])}
                  aria-describedby={describedBy} onChange={(e) => update(i, { end_time: e.target.value })} />
              </div>
              <Button type="button" size="icon" variant="ghost" aria-label={`Xoá khung ${i + 1}`} disabled={slots.length === 1}
                onClick={() => onChange(slots.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            {errors[i] && <p id={errorId} className="text-xs text-destructive">{errors[i]}</p>}
          </div>
        );
      })}
      <Button type="button" size="sm" variant="outline" disabled={slots.length >= MAX_WEEKLY_SLOTS}
        onClick={() => onChange([...slots, { ...newSlot }])}>
        <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Thêm khung giờ
      </Button>
    </fieldset>
  );
}
