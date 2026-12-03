"use client";

/**
 * ScheduleQuickCreatePopover — Google Calendar-style compact create popup.
 * Appears next to drag selection with title input, time display, and quick save.
 * Rendered as a fixed-position portal to escape FullCalendar's overflow:hidden.
 */

import { useRef, useState } from "react";
import { format } from "date-fns";
import { X, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

export interface QuickCreateData {
  title: string;
  startTime: Date;
  endTime: Date;
}

interface ScheduleQuickCreatePopoverProps {
  /** Screen coordinates to anchor the popover */
  anchorX: number;
  anchorY: number;
  startTime: Date;
  endTime: Date;
  onSave: (data: QuickCreateData) => void;
  onMoreOptions: (data: QuickCreateData) => void;
  onClose: () => void;
}

/** Format a Date for display in header, e.g. "Thứ Hai, 23/3" */
function formatDateHeader(d: Date) {
  const days = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return `${days[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`;
}

/** Format time range display, e.g. "09:00 – 10:30" */
function formatTimeRange(start: Date, end: Date) {
  return `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`;
}

const POPOVER_WIDTH = 300;

export default function ScheduleQuickCreatePopover({
  anchorX,
  anchorY,
  startTime,
  endTime,
  onSave,
  onMoreOptions,
  onClose,
}: ScheduleQuickCreatePopoverProps) {
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const currentData: QuickCreateData = { title, startTime, endTime };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave(currentData);
  };

  const handleMoreOptions = () => {
    onMoreOptions({ ...currentData, title: title || "Buổi học mới" });
  };

  // Popover (Radix) neo vào một điểm cố định tại toạ độ màn hình của ô lịch; Radix tự lật/đẩy khi chạm mép màn hình,
  // đóng khi bấm ra ngoài hoặc nhấn Esc.
  return (
    <Popover open onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor asChild>
        <div aria-hidden="true" style={{ position: "fixed", left: anchorX, top: anchorY, width: 0, height: 0 }} />
      </PopoverAnchor>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={12}
        alignOffset={-20}
        collisionPadding={16}
        style={{ width: POPOVER_WIDTH }}
        className="z-[9999] rounded-2xl p-0 shadow-2xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <span className="text-xs font-medium text-muted-foreground">
            {formatDateHeader(startTime)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-6 w-6 rounded-full"
            aria-label="Đóng"
          >
            <X className="w-3.5 h-3.5 text-muted-foreground" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="px-4 pb-4 space-y-3">
          {/* Title input */}
          <Input
            ref={inputRef}
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Thêm tiêu đề"
            aria-label="Tiêu đề buổi học"
            className={cn(
              "h-auto rounded-none border-0 border-b-2 border-border bg-transparent px-0 pb-1 pt-0 text-base font-medium text-foreground sm:text-base",
              "focus-visible:border-blue-500 focus-visible:ring-0 focus-visible:ring-offset-0"
            )}
          />

          {/* Time display */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="w-3.5 h-3.5 rounded-full bg-blue-500 shrink-0" />
            <span className="font-medium">{formatTimeRange(startTime, endTime)}</span>
          </div>

          {/* Action row */}
          <div className="flex items-center justify-between pt-1">
            {/* More options link */}
            <Button
              type="button"
              variant="link"
              onClick={handleMoreOptions}
              className="h-auto gap-1 p-0 text-xs font-medium text-blue-600 hover:text-blue-700 hover:no-underline dark:text-blue-400 dark:hover:text-blue-300"
            >
              Thêm tuỳ chọn
              <ChevronRight className="w-3 h-3" />
            </Button>

            {/* Save button */}
            <Button type="submit" size="sm" disabled={!title.trim()} className="h-auto rounded-full px-4 py-1.5 font-semibold">
              Lưu
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
