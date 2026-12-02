"use client";

import { AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SELECT_CLASS_NAME } from "@/components/classes/class-schedule-field";
import type { PlanRow } from "@/lib/schedule-plan-draft";
import type { ProposedLesson } from "@/services/schedule-plan.service";

/** Các buổi của bản đề xuất, sửa được trước khi xác nhận: ngày, giờ, bài học. `errors[i]` là lỗi của buổi thứ i. */
export function ClassSchedulePlanTable({
  rows,
  errors,
  lessons,
  today,
  onChange,
}: {
  rows: PlanRow[];
  errors: (string | null)[];
  lessons: ProposedLesson[];
  today: string;
  onChange: (index: number, patch: Partial<PlanRow>) => void;
}) {
  return (
    <div className="max-h-[22rem] overflow-auto rounded-md border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-2 py-1.5 font-medium">Buổi</th>
            <th className="px-2 py-1.5 font-medium">Ngày</th>
            <th className="px-2 py-1.5 font-medium">Giờ</th>
            <th className="px-2 py-1.5 font-medium">Bài học</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, i) => (
            <tr key={row.key} className="align-top">
              <td className="px-2 py-1.5 font-medium">{i + 1}</td>
              <td className="px-2 py-1.5">
                {/* Input tự bọc trong div w-full: độ rộng đặt ở khung bọc ngoài. */}
                <div className="w-36">
                  <Input
                    type="date"
                    aria-label={`Ngày buổi ${i + 1}`}
                    min={today}
                    value={row.date}
                    onChange={(e) => onChange(i, { date: e.target.value })}
                    className="h-8"
                  />
                </div>
              </td>
              <td className="px-2 py-1.5">
                <div className="flex items-center gap-1">
                  <div className="w-24 shrink-0">
                    <Input type="time" aria-label={`Giờ bắt đầu buổi ${i + 1}`} value={row.start_time}
                      onChange={(e) => onChange(i, { start_time: e.target.value })} className="h-8" />
                  </div>
                  <span aria-hidden="true">–</span>
                  <div className="w-24 shrink-0">
                    <Input type="time" aria-label={`Giờ kết thúc buổi ${i + 1}`} value={row.end_time}
                      onChange={(e) => onChange(i, { end_time: e.target.value })} className="h-8" />
                  </div>
                </div>
                {errors[i] && (
                  <p role="alert" className="mt-1 flex items-center gap-1 text-xs text-destructive">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" /> {errors[i]}
                  </p>
                )}
              </td>
              <td className="px-2 py-1.5">
                <select
                  aria-label={`Bài học buổi ${i + 1}`}
                  value={row.lesson_id}
                  onChange={(e) => onChange(i, { lesson_id: e.target.value })}
                  className={`${SELECT_CLASS_NAME} h-8 min-w-[12rem] py-1`}
                >
                  <option value="">Không gắn bài</option>
                  {lessons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.section_title} · {l.title}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
