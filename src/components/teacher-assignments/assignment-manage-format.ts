/**
 * Nhãn và định dạng dùng chung cho các màn "Quản lý bài tập" của giảng viên (việc cần làm, danh sách, chi tiết, chấm nhanh).
 */
import { formatVnDateTime } from "@/lib/vn-datetime";
import { formatScoreVi } from "@/lib/format-score-vi";
import { machineScoreToTen } from "@/lib/submission-grading";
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

/**
 * Ô `datetime-local` hiểu theo GIỜ VIỆT NAM (không theo múi giờ máy người dùng), cùng quy ước hiển thị của app: ISO →
 * "YYYY-MM-DDTHH:mm" giờ VN; rỗng khi không có.
 */
export function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const vn = new Date(d.getTime() + VN_OFFSET_MS);
  return vn.toISOString().slice(0, 16);
}

/** Ngược lại: "YYYY-MM-DDTHH:mm" giờ VN → RFC3339 (UTC); rỗng/hỏng → null. */
export function fromDateTimeLocalValue(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Ngày hôm nay theo giờ Việt Nam: [00:00, 23:59:59.999] giờ VN, dạng RFC3339 (UTC). */
export function vnTodayRange(now: Date = new Date()): { from: string; to: string } {
  const ymd = new Date(now.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
  const start = new Date(`${ymd}T00:00:00+07:00`).getTime();
  return { from: new Date(start).toISOString(), to: new Date(start + 86_400_000 - 1).toISOString() };
}

const VN_OFFSET_MS = 7 * 3_600_000;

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

/** "7/10", "7,2/10": điểm máy chấm (thang 100) hiển thị theo thang 10. */
export function formatMachineScore(score100: number | null | undefined): string {
  if (score100 === null || score100 === undefined) return "—";
  return `${formatScoreVi(machineScoreToTen(score100))}/10`;
}

/** Màn "Sửa đề" của một bài. */
export function assignmentEditHref(id: string) {
  return `/teacher/assignments/${id}/edit`;
}

/**
 * Người gọi có được ghi trên bài không (`can_write`, backend #253). Vắng (backend cũ) = được, giữ hành vi trước đây; chỉ `false`
 * (scope=org mà không phải chủ tổ chức) mới ẩn thao tác ghi.
 */
export function canWriteAssignment(a: { can_write?: boolean }): boolean {
  return a.can_write !== false;
}

/**
 * Hiện nút "Cho 0 điểm" trên dòng việc cần làm / danh sách: `zero_grade_allowed && can_write`. Backend cũ chưa trả
 * `zero_grade_allowed` thì dùng `fallback` (hành vi hiện có của nơi gọi).
 */
export function zeroGradeVisible(a: { zero_grade_allowed?: boolean; can_write?: boolean }, fallback: boolean): boolean {
  if (!canWriteAssignment(a)) return false;
  return a.zero_grade_allowed === undefined ? fallback : a.zero_grade_allowed;
}

/** Mở cây Khoá → Lớp → Buổi ở đúng lớp (và buổi chứa bài, nếu có) để công bố / sửa bản nháp. */
export function draftEditHref(classId?: string | null, sessionId?: string | null) {
  const params = new URLSearchParams({ tab: "all", view: "tree" });
  if (classId) params.set("classId", classId);
  if (classId && sessionId) params.set("sessionId", sessionId);
  return `/teacher/assignments?${params.toString()}`;
}

export function submissionsPageHref(id: string) {
  return `/teacher/assignments/${id}/submissions`;
}

/**
 * Đã hết cửa sổ nộp bài chưa (điều kiện của "Cho 0 điểm", cùng luật với backend): đóng sớm; hoặc không cho nộp muộn và đã
 * qua hạn + ân hạn; hoặc cho nộp muộn có giới hạn ngày và đã qua hạn + số ngày đó. Cho nộp muộn không giới hạn thì chỉ khi
 * đóng sớm. Chưa có luật nộp muộn (API bài tập cũ chưa tải) thì dựa vào `status` của backend.
 */
export function submissionWindowClosed(
  ref: Pick<TeacherAssignmentRef, "status" | "closed_at" | "end_time">,
  rules?: { allow_late_submission?: boolean; max_late_days?: number; grace_period_minutes?: number } | null,
  now: Date = new Date()
): boolean {
  if (ref.status === "closed" || (ref.closed_at && new Date(ref.closed_at).getTime() <= now.getTime())) return true;
  if (!ref.end_time) return false;
  if (!rules) return ref.status === "past_due";
  const end = new Date(ref.end_time).getTime();
  if (!rules.allow_late_submission) return now.getTime() > end + (rules.grace_period_minutes ?? 15) * 60_000;
  if ((rules.max_late_days ?? 0) > 0) return now.getTime() > end + (rules.max_late_days ?? 0) * 86_400_000;
  return false;
}
