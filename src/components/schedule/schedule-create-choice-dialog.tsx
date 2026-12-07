"use client";

import { format } from "date-fns";
import { CalendarPlus, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface SelectedRange {
  start: Date;
  end: Date;
}

/**
 * Kéo chọn một khoảng trên lịch giảng dạy: hỏi tạo gì trong khoảng đó, vì lịch có hai loại khác hẳn nhau.
 * "Buổi học cho lớp" là buổi học thật của một lớp (điểm danh, thông báo học viên); "Việc riêng" chỉ mình giảng viên thấy.
 */
export function ScheduleCreateChoiceDialog({
  range,
  onOpenChange,
  onPickSession,
  onPickPersonal,
}: {
  /** null = đóng. */
  range: SelectedRange | null;
  onOpenChange: (open: boolean) => void;
  onPickSession: (range: SelectedRange) => void;
  onPickPersonal: (range: SelectedRange) => void;
}) {
  return (
    <Dialog open={!!range} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tạo gì trong khoảng này?</DialogTitle>
          <DialogDescription>
            {range ? `${format(range.start, "dd/MM/yyyy")}, ${format(range.start, "HH:mm")} – ${format(range.end, "HH:mm")}` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => range && onPickSession(range)}
            className="h-auto items-start justify-start gap-3 whitespace-normal p-4 text-left"
          >
            <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" aria-hidden="true" />
            <span className="space-y-0.5">
              <span className="block font-semibold">Buổi học cho lớp</span>
              <span className="block text-xs font-normal text-muted-foreground">Buổi lẻ hoặc buổi bù của một lớp; học viên thấy trên lịch và được thông báo.</span>
            </span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => range && onPickPersonal(range)}
            className="h-auto items-start justify-start gap-3 whitespace-normal p-4 text-left"
          >
            <CalendarPlus className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" aria-hidden="true" />
            <span className="space-y-0.5">
              <span className="block font-semibold">Lịch riêng</span>
              <span className="block text-xs font-normal text-muted-foreground">Việc cá nhân (họp, nhắc việc...) chỉ mình bạn thấy.</span>
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
