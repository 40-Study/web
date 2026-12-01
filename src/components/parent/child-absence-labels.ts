import type { AbsenceRequestStatus } from "@/services/absence-request.service";

/** Màu huy hiệu trạng thái đơn xin phép (dùng chung tab phụ huynh và trang giảng viên). */
export const ABSENCE_STATUS_BADGE: Record<AbsenceRequestStatus, string> = {
  pending: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  approved: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  rejected: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  cancelled: "bg-muted text-foreground/85 dark:bg-gray-800 dark:text-gray-300",
};
