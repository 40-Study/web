import { ApiError } from "@/lib/errors";
import type { TimesheetRow, TimesheetStatus } from "@/types/org-timesheet";

const monthFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
});

export function currentTimesheetMonth(now = new Date()): string {
  const parts = monthFormat.formatToParts(now);
  return `${parts.find((p) => p.type === "year")?.value}-${parts.find((p) => p.type === "month")?.value}`;
}

export function isTimesheetMonth(value: string | null): value is string {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "") && !value?.startsWith("0000");
}

export const timesheetStatusLabels: Record<TimesheetStatus, string> = {
  draft: "Nháp",
  confirmed: "Đã xác nhận",
  approved: "Đã duyệt",
};

export function hasTimesheetWork(row: TimesheetRow): boolean {
  return [
    row.sessions_count,
    row.substitute_sessions,
    row.taught_minutes,
    row.attendance_sessions,
    row.live_sessions,
    row.live_minutes,
  ].some((count) => count > 0);
}

export const timesheetFeeLockedMessage = "Tổ chức quá hạn phí sàn. Bạn vẫn có thể xem bảng công.";

const errors: Record<string, string> = {
  TIMESHEET_LOCKED: "Bảng công tháng này đã khoá.",
  TIMESHEET_APPROVED: "Bảng công đã được duyệt.",
  TIMESHEET_MONTH_NOT_ENDED: "Chỉ khoá được bảng công của tháng đã kết thúc.",
  TIMESHEET_FUTURE_MONTH: "Tháng này chưa bắt đầu.",
  TIMESHEET_NOT_CONFIRMED: "Giảng viên cần xác nhận trước khi bạn duyệt.",
  TIMESHEET_CHANGED: "Số liệu đã đổi. Dòng được đưa về nháp để giảng viên xác nhận lại.",
  TIMESHEET_BAD_MONTH: "Tháng không hợp lệ.",
  ORG_FORBIDDEN: "Bạn không có quyền thực hiện thao tác này trong tổ chức.",
  PLATFORM_FEE_EXPIRED: timesheetFeeLockedMessage,
};

export function describeTimesheetError(error: unknown): string {
  if (error instanceof ApiError) {
    if (errors[error.code]) return errors[error.code];
    if (error.status === 404) return "Chưa có bảng công cho tháng này.";
    if (error.status === 403) return "Bạn không có quyền thực hiện thao tác này trong tổ chức.";
  }
  return "Không thể xử lý bảng công. Vui lòng thử lại.";
}
