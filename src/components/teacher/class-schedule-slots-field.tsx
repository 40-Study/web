"use client";

import { useId } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TimeInput24h } from "@/components/ui/time-input-24h";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
              {/* Ô chọn và Input đều rộng hết dòng: bọc trong khung rộng cố định để cả khung giờ nằm trên một dòng. */}
              <div className="w-32 shrink-0">
                <Select value={String(slot.day_of_week)} onValueChange={(v) => update(i, { day_of_week: Number(v) })}>
                  <SelectTrigger aria-label={`Thứ của khung ${i + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_OPTIONS.map((o) => <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-28 shrink-0">
                <TimeInput24h aria-label={`Giờ bắt đầu khung ${i + 1}`} value={slot.start_time} aria-invalid={Boolean(errors[i])}
                  aria-describedby={describedBy} onValueChange={(v) => update(i, { start_time: v })} />
              </div>
              <span aria-hidden="true">–</span>
              <div className="w-28 shrink-0">
                <TimeInput24h aria-label={`Giờ kết thúc khung ${i + 1}`} value={slot.end_time} aria-invalid={Boolean(errors[i])}
                  aria-describedby={describedBy} onValueChange={(v) => update(i, { end_time: v })} />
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
