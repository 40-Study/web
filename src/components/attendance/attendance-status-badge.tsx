"use client";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import type { AttendanceStatus } from "@/services/session.service";

/** Nhãn + màu cho 4 trạng thái backend (model.AttendanceStatus) */
export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  { label: string; badge: string; button: string }
> = {
  present: {
    label: "Có mặt",
    badge: "bg-green-100 text-green-700 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30",
    button: "bg-green-600 text-white border-green-600",
  },
  late: {
    label: "Đi trễ",
    badge: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    button: "bg-amber-500 text-white border-amber-500",
  },
  absent: {
    label: "Vắng",
    badge: "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30",
    button: "bg-red-600 text-white border-red-600",
  },
  excused: {
    label: "Có phép",
    badge: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
    button: "bg-blue-600 text-white border-blue-600",
  },
};

/**
 * Class của nút chọn trạng thái (dùng với <Button variant="outline">): đang chọn thì tô màu theo trạng thái,
 * giữ nguyên màu nền khi rê chuột (Button outline mặc định đổi nền khi hover).
 */
export function statusToggleClass(status: AttendanceStatus, active: boolean, extra?: string): string {
  const meta = ATTENDANCE_STATUS_META[status];
  const hoverActive = meta.button
    .split(" ")
    .filter((c) => c.startsWith("bg-"))
    .map((c) => `hover:${c}`);
  return cn(
    "h-auto rounded-full px-3 text-xs shadow-none transition-colors",
    active ? [meta.button, ...hoverActive] : "border-border bg-card text-muted-foreground hover:bg-muted",
    extra
  );
}

/** Thứ tự hiển thị nút trong bảng điểm danh */
export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  "present",
  "late",
  "absent",
  "excused",
];

export function AttendanceStatusBadge({
  status,
  className,
}: {
  status: AttendanceStatus;
  className?: string;
}) {
  const meta = ATTENDANCE_STATUS_META[status];

  return (
    <Badge className={cn("shrink-0 whitespace-nowrap border", meta.badge, className)}>
      {meta.label}
    </Badge>
  );
}
