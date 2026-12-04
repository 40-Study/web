/**
 * Nhãn và định dạng dùng chung cho các màn "Quản lý bài tập" của giảng viên (việc cần làm, danh sách, chi tiết, chấm nhanh).
 */
import { formatVnDateTime } from "@/lib/vn-datetime";
import type {
  AssignmentKind,
  AssignmentManageStatus,
  RosterRowState,
  TeacherAssignmentRef,
} from "@/services/assignment-manage.service";
import type { AssignmentType } from "@/services/assignment.service";

export const STATUS_LABEL: Record<AssignmentManageStatus, string> = {
  draft: "Nháp",
  scheduled: "Hẹn giờ",
  open: "Đang mở",
  past_due: "Quá hạn",
  closed: "Đã đóng",
};

export const KIND_LABEL: Record<AssignmentKind, string> = {
  code: "Code",
  multiple_choice: "Trắc nghiệm",
  essay: "Tự luận",
};

export const TYPE_LABEL: Record<AssignmentType, string> = {
  live_coding: "Lập trình trực tiếp",
  homework: "Bài tập về nhà",
  project: "Dự án",
};

export const ROSTER_STATE_LABEL: Record<RosterRowState, string> = {
  not_submitted: "Chưa nộp",
  finalized: "Đã chốt",
  needs_manual_grading: "Cần chấm tay",
  judge_error: "Lỗi chấm",
  stuck_pending: "Chấm treo",
  judging: "Đang chấm",
  awaiting_finalization: "Chờ chốt",
};

/** Lý do bỏ qua của chốt điểm / cho 0 điểm / nhắc nộp (backend trả mã máy). */
export const SKIP_REASON_LABEL: Record<string, string> = {
  not_accepted: "chưa đạt hết test",
  not_auto_graded: "cần chấm tay",
  not_graded_yet: "đang chấm hoặc lỗi chấm",
  already_final: "đã chốt từ trước",
  departed: "đã rời lớp",
  column_conflict: "trùng cột sổ điểm",
  column_ambiguous: "nhiều cột sổ điểm cùng tên",
  not_in_class: "không thuộc lớp",
  no_submission: "chưa nộp bài",
  already_submitted: "đã nộp bài",
  extension_active: "đang có gia hạn riêng",
  has_grade: "đã có điểm",
  cooldown: "vừa được nhắc trong 24 giờ",
  no_auto_zero_grade: "không có điểm 0 tự động",
  grade_final: "điểm đã chốt",
};

export function skipReasonLabel(reason: string): string {
  return SKIP_REASON_LABEL[reason] ?? reason;
}

/** "05/12, 23:59": ngày/tháng + giờ theo giờ Việt Nam, đủ cho danh sách trong vài tuần quanh hôm nay. */
export function formatShortDateTime(iso?: string | null): string {
  const full = formatVnDateTime(iso);
  if (full === "—") return full;
  const [date, time] = full.split(" ");
  return `${date.slice(0, 5)}, ${time}`;
}

/** "còn 20 giờ" / "còn 3 ngày" / "đã qua"; null khi không có hạn. */
export function timeLeftLabel(iso: string | undefined | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now.getTime();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return "đã qua hạn";
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return `còn ${Math.max(1, Math.round(ms / 60_000))} phút`;
  if (hours < 48) return `còn ${hours} giờ`;
  return `còn ${Math.floor(hours / 24)} ngày`;
}

/** Giá trị cho `<input type="datetime-local">` (giờ máy người dùng) từ ISO; rỗng khi không có. */
export function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Ngược lại: giá trị datetime-local → RFC3339 (UTC); rỗng/hỏng → null. */
export function fromDateTimeLocalValue(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "K12-A · hết hạn 02/12, 23:59": dòng phụ của một bài. */
export function assignmentMeta(a: Pick<TeacherAssignmentRef, "class_name">, ...parts: (string | null | undefined | false)[]) {
  return [a.class_name, ...parts].filter(Boolean).join(" · ");
}

export function assignmentHref(id: string, tab?: string) {
  return tab ? `/teacher/assignments/${id}?tab=${tab}` : `/teacher/assignments/${id}`;
}

export function quickGradeHref(id: string) {
  return `/teacher/assignments/${id}/grade`;
}

export function studentHref(studentId: string) {
  return `/teacher/students/${studentId}`;
}

/** Đọc `next_allowed_at` của 409 REMINDER_COOLDOWN (trường nằm ở gốc body lỗi). */
export function cooldownUntil(error: unknown): string | null {
  const body = (error as { responseBody?: Record<string, unknown> } | null)?.responseBody;
  const value = body?.next_allowed_at;
  return typeof value === "string" ? value : null;
}

export function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}
