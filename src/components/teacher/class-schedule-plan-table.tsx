"use client";

import { useId } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TimeInput24h } from "@/components/ui/time-input-24h";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PlanRow } from "@/lib/schedule-plan-draft";
import type { ProposedLesson } from "@/services/schedule-plan.service";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Radix SelectItem không nhận value rỗng: "không gắn bài" dùng giá trị này, đổi về "" ở ranh giới state. */
const NO_LESSON = "__none__";

/**
 * Các buổi của bản đề xuất, sửa được trước khi xác nhận: ngày, giờ, bài học; xoá buổi (vd ngày nghỉ lễ). `errors[i]` là lỗi của buổi
 * thứ i: hiện dưới dòng và gắn vào ô qua aria-describedby (bản tóm tắt số lỗi đọc cho trình đọc màn hình nằm ở editor).
 */
export function ClassSchedulePlanTable({
  rows,
  errors,
  lessons,
  today,
  onChange,
  onRemove,
}: {
  rows: PlanRow[];
  errors: (string | null)[];
  lessons: ProposedLesson[];
  today: string;
  onChange: (index: number, patch: Partial<PlanRow>) => void;
  onRemove: (index: number) => void;
}) {
  const baseId = useId();
  return (
    <div className="max-h-[22rem] overflow-auto rounded-md border border-border">
      <Table className="w-full text-sm">
        <TableCaption className="sr-only">Các buổi học của lịch đề xuất</TableCaption>
        <TableHeader className="sticky top-0 z-10 bg-muted text-left text-xs text-muted-foreground">
          <TableRow>
            <TableHead scope="col" className="px-2 py-1.5 font-medium">Buổi</TableHead>
            <TableHead scope="col" className="px-2 py-1.5 font-medium">Ngày</TableHead>
            <TableHead scope="col" className="px-2 py-1.5 font-medium">Giờ</TableHead>
            <TableHead scope="col" className="px-2 py-1.5 font-medium">Bài học</TableHead>
            <TableHead scope="col" className="px-2 py-1.5 font-medium"><span className="sr-only">Xoá</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-border">
          {rows.map((row, i) => {
            const errorId = `${baseId}-row-${row.key}-error`;
            const invalid = Boolean(errors[i]);
            const describedBy = invalid ? errorId : undefined;
            return (
              <TableRow key={row.key} className={invalid ? "bg-destructive/5 align-top" : "align-top"}>
                <TableCell className="px-2 py-1.5 font-medium">{i + 1}</TableCell>
                <TableCell className="px-2 py-1.5">
                  {/* Input tự bọc trong div w-full: độ rộng đặt ở khung bọc ngoài. */}
                  <div className="w-36">
                    <Input type="date" aria-label={`Ngày buổi ${i + 1}`} min={today} value={row.date} className="h-8"
                      aria-invalid={invalid} aria-describedby={describedBy}
                      onChange={(e) => onChange(i, { date: e.target.value })} />
                  </div>
                </TableCell>
                <TableCell className="px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <div className="w-24 shrink-0">
                      <TimeInput24h aria-label={`Giờ bắt đầu buổi ${i + 1}`} value={row.start_time} className="h-8"
                        aria-invalid={invalid} aria-describedby={describedBy}
                        onValueChange={(v) => onChange(i, { start_time: v })} />
                    </div>
                    <span aria-hidden="true">–</span>
                    <div className="w-24 shrink-0">
                      <TimeInput24h aria-label={`Giờ kết thúc buổi ${i + 1}`} value={row.end_time} className="h-8"
                        aria-invalid={invalid} aria-describedby={describedBy}
                        onValueChange={(v) => onChange(i, { end_time: v })} />
                    </div>
                  </div>
                  {errors[i] && (
                    <p id={errorId} className="mt-1 flex items-center gap-1 text-xs text-destructive">
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" /> {errors[i]}
                    </p>
                  )}
                </TableCell>
                <TableCell className="px-2 py-1.5">
                  <Select
                    value={row.lesson_id || NO_LESSON}
                    onValueChange={(v) => onChange(i, { lesson_id: v === NO_LESSON ? "" : v })}
                  >
                    <SelectTrigger aria-label={`Bài học buổi ${i + 1}`} className="h-8 min-w-[12rem] py-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-w-[calc(100vw-1.5rem)]">
                      <SelectItem value={NO_LESSON}>Không gắn bài</SelectItem>
                      {lessons.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {`${l.section_title} · ${l.title}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="px-1 py-1.5">
                  <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label={`Xoá buổi ${i + 1}`}
                    disabled={rows.length === 1} onClick={() => onRemove(i)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
