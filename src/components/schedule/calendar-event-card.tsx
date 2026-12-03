"use client";

import { useRef, useState, useLayoutEffect } from "react";
import { format, parseISO } from "date-fns";
import { Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ScheduleEvent } from "./week-calendar-grid";
import { SCHEDULE_KIND_COLOR } from "./schedule-kind-colors";

/**
 * Color palette per event source. Màu theo nguồn khớp chú thích ở cột trái (`SCHEDULE_KINDS`): lớp trực tuyến xanh dương,
 * thời khoá biểu xanh ngọc, buổi học của lớp tím. Chỉ buổi live đang diễn ra đổi sang đỏ; ghi chú/giao việc (không có
 * nguồn trong chú thích) giữ màu tím nhạt riêng.
 */
export function getEventColor(event: ScheduleEvent) {
  if (event.kind === "class-schedule") {
    return {
      border: "border-l-teal-600",
      bg: "bg-teal-50 dark:bg-teal-500/10",
      text: "text-teal-700 dark:text-teal-300",
      tagBg: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
      fc: SCHEDULE_KIND_COLOR["class-schedule"],
    };
  }
  if (event.kind === "class-session") {
    return {
      border: "border-l-violet-600",
      bg: "bg-violet-50 dark:bg-violet-500/10",
      text: "text-violet-700 dark:text-violet-300",
      tagBg: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
      fc: SCHEDULE_KIND_COLOR["class-session"],
    };
  }
  if (event.tag === "GIAO VIỆC" || event.type === "hybrid") {
    return {
      border: "border-l-purple-500",
      bg: "bg-purple-50 dark:bg-purple-500/10",
      text: "text-purple-700 dark:text-purple-300",
      tagBg: "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300",
      fc: "#a855f7",
    };
  }
  if (event.status === "ongoing") {
    return {
      border: "border-l-red-500",
      bg: "bg-red-50 dark:bg-red-500/10",
      text: "text-red-700 dark:text-red-300",
      tagBg: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
      fc: "#ef4444",
    };
  }
  return {
    border: "border-l-blue-600",
    bg: "bg-blue-50 dark:bg-blue-500/10",
    text: "text-blue-700 dark:text-blue-300",
    tagBg: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    fc: SCHEDULE_KIND_COLOR.livestream,
  };
}

interface CalendarEventCardProps {
  event: ScheduleEvent;
}

/** Dưới bề rộng này (px) thẻ chỉ hiện giờ bắt đầu và cho tiêu đề xuống dòng thay vì cắt còn vài ký tự. */
const NARROW_WIDTH = 96;

/** Event card rendered inside FullCalendar eventContent */
export default function CalendarEventCard({ event }: CalendarEventCardProps) {
  const colors = getEventColor(event);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 200, height: 100 });

  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: rect.width, height: rect.height });
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // Layout modes based on height / width
  const { width, height } = size;
  const isCompact = height < 36;
  const isMedium = height >= 36 && height < 60;
  const isNarrow = width < NARROW_WIDTH;

  const startStr = format(parseISO(event.startTime), "HH:mm");
  const timeStr = isNarrow ? startStr : `${startStr} – ${format(parseISO(event.endTime), "HH:mm")}`;

  return (
    <div
      ref={containerRef}
      className={cn(
        "h-full rounded border-l-[3px] overflow-hidden cursor-pointer transition-shadow hover:shadow-md",
        colors.border,
        colors.bg
      )}
    >
      {/* Compact layout: one line when wide, title wraps when narrow */}
      {isCompact && (
        <div className="h-full px-1.5 flex items-center gap-1.5 overflow-hidden">
          <span className={cn("text-[11px] font-semibold shrink-0", colors.text)}>{startStr}</span>
          <span className="text-[11px] font-medium text-foreground leading-[1.15] break-words line-clamp-2 min-w-0">
            {event.title}
          </span>
        </div>
      )}

      {/* Medium layout: time + title same area */}
      {isMedium && (
        <div className="h-full px-1.5 py-1 flex flex-col justify-center overflow-hidden">
          <span className={cn("text-[11px] font-semibold leading-tight", colors.text)}>{timeStr}</span>
          <span
            className={cn(
              "text-[11px] font-semibold text-foreground leading-tight break-words",
              isNarrow ? "line-clamp-2" : "truncate"
            )}
          >
            {event.title}
          </span>
        </div>
      )}

      {/* Full layout: stacked with bottom info */}
      {!isCompact && !isMedium && (
        <div className="h-full p-1.5 flex flex-col justify-between">
          <div className="min-w-0">
            <p className={cn("text-[11px] font-semibold leading-tight", colors.text)}>{timeStr}</p>
            <p
              className={cn(
                "font-semibold text-foreground text-[11px] mt-0.5 leading-tight break-words",
                isNarrow ? "line-clamp-4" : "line-clamp-2"
              )}
            >
              {event.title}
            </p>
          </div>
          {/* Bottom row: tag / participants / recurrence */}
          <div className="flex items-center justify-between gap-1 mt-1">
            {event.tag && (
              <span className={cn("text-[10px] font-bold px-1 py-0.5 rounded truncate", colors.tagBg)}>
                {event.tag}
              </span>
            )}
            <div className="flex items-center gap-1 ml-auto">
              {event.recurrenceRule && <Repeat className={cn("w-2.5 h-2.5 shrink-0", colors.text)} />}
              {event.participants && (
                <span className="text-[10px] text-muted-foreground">+{event.participants}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
