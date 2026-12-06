/**
 * Chọn lớp khi mua khoá (contract class-selection): nhãn hiển thị + luật "khi nào bắt chọn lớp".
 * Thuần hàm, không đụng React/mạng để cả trang khoá, giỏ hàng và checkout dùng chung một luật.
 */

import { ApiError } from "@/lib/errors";
import { formatVnDateOnly } from "@/lib/vn-datetime";
import { toDateOnly } from "@/lib/class-schedule-validation";
import type { OpenClass, OpenClassNextSession, OpenClassSchedule } from "@/services/open-class.service";
import type { MyClassResult } from "@/services/my-class.service";
import { normalizeDeliveryMode } from "@/lib/course-delivery-mode";

/** 409: lớp đã đủ chỗ. */
export const CLASS_FULL_CODE = "CLASS_FULL";
/** 400: lớp không thuộc khoá, đã lưu trữ hoặc đã kết thúc. */
export const CLASS_NOT_OPEN_CODE = "CLASS_NOT_OPEN";

/** Lỗi do LỚP đã chọn (hết chỗ / không còn mở). Khớp theo `code` (duy nhất), không phụ thuộc status. */
export function isClassConflictError(error: unknown): error is ApiError {
  return error instanceof ApiError && (error.code === CLASS_FULL_CODE || error.code === CLASS_NOT_OPEN_CODE);
}

/** Cụm "vừa hết chỗ" / "không còn mở" theo mã lỗi, để câu báo nêu đúng nguyên nhân. */
export function classConflictReason(error: ApiError): string {
  return error.code === CLASS_NOT_OPEN_CODE ? "không còn mở đăng ký" : "vừa hết chỗ";
}

/**
 * Biến của mutation thêm giỏ / ghi danh: chuỗi `courseId` (cách gọi cũ, không chọn lớp) hoặc object kèm `classId`.
 * Giữ cả hai để các nơi gọi cũ không đổi.
 */
export type CourseClassVars = string | { courseId: string; classId?: string | null };

export function splitCourseClassVars(vars: CourseClassVars): { courseId: string; classId: string | null } {
  return typeof vars === "string"
    ? { courseId: vars, classId: null }
    : { courseId: vars.courseId, classId: vars.classId ?? null };
}

// ─── Nhãn hiển thị ──────────────────────────────────────────────────────────

/** day_of_week của backend (0 = Chủ nhật) -> "Thứ 2" … "Thứ 7", "Chủ nhật". */
export function weekdayShort(dayOfWeek: number): string {
  return dayOfWeek === 0 ? "Chủ nhật" : `Thứ ${dayOfWeek + 1}`;
}

const hhmm = (value: string) => value.slice(0, 5);

/** "Thứ 2, 19:00–21:00 · Phòng A1". */
export function formatScheduleLine(schedule: OpenClassSchedule): string {
  const base = `${weekdayShort(schedule.day_of_week)}, ${hhmm(schedule.start_time)}–${hhmm(schedule.end_time)}`;
  return schedule.room ? `${base} · Phòng ${schedule.room}` : base;
}

/** "Thứ 4, 02/12/2026 · 19:00–21:00". Thứ tính từ chuỗi ngày thuần (không qua múi giờ máy). */
export function formatNextSession(next: OpenClassNextSession): string {
  const ymd = toDateOnly(next.date);
  const day = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  const date = Number.isNaN(day) ? formatVnDateOnly(ymd) : `${weekdayShort(day)}, ${formatVnDateOnly(ymd)}`;
  return `${date} · ${hhmm(next.start_time)}–${hhmm(next.end_time)}`;
}

/** "01/12/2026 – 01/03/2027", "Từ 01/12/2026" hoặc null khi lớp chưa có ngày. */
export function formatClassDates(openClass: Pick<OpenClass, "start_date" | "end_date">): string | null {
  const start = toDateOnly(openClass.start_date);
  const end = toDateOnly(openClass.end_date);
  if (start && end) return `${formatVnDateOnly(start)} – ${formatVnDateOnly(end)}`;
  if (start) return `Từ ${formatVnDateOnly(start)}`;
  if (end) return `Đến ${formatVnDateOnly(end)}`;
  return null;
}

/** "Còn 18 chỗ" / "Không giới hạn" / "Đã đủ chỗ". */
export function seatsLabel(openClass: Pick<OpenClass, "is_full" | "seats_left">): string {
  if (openClass.is_full) return "Đã đủ chỗ";
  if (openClass.seats_left === null) return "Không giới hạn";
  return `Còn ${openClass.seats_left} chỗ`;
}

export function teachersLabel(openClass: Pick<OpenClass, "teachers">): string {
  return openClass.teachers.map((t) => t.full_name).join(", ");
}

// ─── Luật chọn lớp ──────────────────────────────────────────────────────────

/** Lớp còn chỗ, chọn được. */
export const pickableClasses = (classes: OpenClass[]) => classes.filter((c) => !c.is_full);

/**
 * Trạng thái chọn lớp của MỘT khoá trong giỏ/checkout.
 * - `unknown`: chưa có danh sách (đang tải hoặc lỗi): không khẳng định gì, nơi gọi tự quyết.
 * - `not-required`: backend không có endpoint (null), hoặc không còn lớp nào chọn được và chưa chọn gì.
 * - `needs-pick`: có lớp còn chỗ mà chưa chọn.
 * - `invalid`: đã chọn nhưng lớp đó hết chỗ hoặc không còn trong danh sách mở.
 * - `no-open-class`: khoá học theo lớp (`cohort`) không còn lớp nào chọn được: không mua được (backend trả 409 COURSE_NO_OPEN_CLASS),
 *   học viên phải về trang khoá đăng ký nhận thông báo khai giảng.
 */
export type ClassPickStatus = "unknown" | "not-required" | "needs-pick" | "invalid" | "ok" | "no-open-class";

export function classPickStatus(
  pickedId: string | null | undefined,
  classes: OpenClass[] | null | undefined,
  /** Hình thức học của khoá (`delivery_mode`); vắng = `self_paced` (không có lớp). */
  deliveryMode?: unknown
): ClassPickStatus {
  // Khoá tự học không có lớp: không bao giờ bắt chọn lớp, kể cả khi API còn trả lớp hay dòng giỏ còn giữ lớp cũ.
  if (normalizeDeliveryMode(deliveryMode) !== "cohort") return "not-required";
  if (classes === undefined) return "unknown";
  if (classes === null) return "not-required";
  if (pickedId) {
    const picked = classes.find((c) => c.id === pickedId);
    if (picked && (!picked.is_full || picked.is_member)) return "ok";
  }
  const hasPickable = pickableClasses(classes).length > 0;
  if (!hasPickable && normalizeDeliveryMode(deliveryMode) === "cohort") return "no-open-class";
  if (pickedId) return "invalid";
  return hasPickable ? "needs-pick" : "not-required";
}

/** Trạng thái chặn thanh toán: phải chọn (lại) lớp trước, hoặc khoá theo lớp chưa mở lớp. */
export const isClassPickBlocking = (status: ClassPickStatus) =>
  status === "needs-pick" || status === "invalid" || status === "no-open-class";

/**
 * Tên lớp vi phạm theo body lỗi của backend (`class_name`, #172 gửi kèm `class_id`, `course_title`). Không có tên trong body
 * thì tra `class_id` trong `picked` (lớp web đã biết). Không xác định được -> `undefined`, nơi gọi tự chọn câu chung.
 */
export function conflictClassName(
  error: ApiError,
  picked: { class_id?: string | null; class_name?: string | null }[] = []
): string | undefined {
  const body = error.responseBody;
  const fromBody = typeof body?.class_name === "string" ? body.class_name.trim() : "";
  if (fromBody) return fromBody;
  const classId = typeof body?.class_id === "string" ? body.class_id : null;
  return classId ? picked.find((p) => p.class_id === classId)?.class_name?.trim() || undefined : undefined;
}

/** Tên các lớp ĐÃ CHỌN trong giỏ mà bản tải mới cho thấy hết chỗ/đã đóng, để nêu trong câu báo lỗi. */
export function unavailablePickedClassNames(
  items: { course_id: string; class_id?: string | null; class_name?: string | null }[],
  byCourse: Record<string, OpenClass[] | null | undefined>
): string[] {
  return items
    // Dòng đã chọn lớp chỉ có ở khoá học theo lớp.
    .filter((item) => {
      if (!item.class_id) return false;
      const status = classPickStatus(item.class_id, byCourse[item.course_id], "cohort");
      return status === "invalid" || status === "no-open-class";
    })
    .map((item) => item.class_name || "đã chọn");
}

/** Câu báo lỗi chọn lớp: nêu tên lớp khi xác định được, `where` = nơi chọn lại ("trong giỏ hàng" mặc định). */
export function classConflictMessage(names: string[], error: ApiError, where = "trong giỏ hàng"): string {
  const reason = classConflictReason(error);
  const subject = names.length > 0 ? `Lớp ${names.join(", ")}` : "Một lớp bạn chọn";
  return `${subject} ${reason}, chọn lớp khác ${where}.`;
}

// ─── Lớp của học viên đã ghi danh ───────────────────────────────────────────

/** Lớp của học viên trong khoá: đã vào lớp `name` (`ended` = lớp đã kết thúc), hoặc khoá có lớp mở mà chưa được xếp. */
export type EnrolledClassLabel = { kind: "member"; classId: string; name: string; ended?: boolean } | { kind: "pending" };

/**
 * "Lớp của bạn" / "Chờ xếp lớp" của một khoá đã ghi danh.
 * - `my-class` hỏi được: tin nó (thấy cả lớp đã kết thúc). Không ở lớp nào + khoá có lớp đang mở -> `pending`.
 * - Backend cũ (404): quay về `is_member` của các lớp đang mở (chỉ thấy lớp còn mở, nên chỉ là ước lượng).
 * - Chưa biết (đang tải / lỗi): `null`, không khẳng định gì (không nói "Chờ xếp lớp" khi chưa chắc).
 */
export function enrolledClassLabel(
  my: MyClassResult | undefined,
  openClasses: OpenClass[] | null | undefined
): EnrolledClassLabel | null {
  if (!my) return null;
  if (my.supported && my.myClass) {
    return { kind: "member", classId: my.myClass.class_id, name: my.myClass.class_name, ...(my.myClass.is_ended ? { ended: true } : {}) };
  }
  if (!Array.isArray(openClasses) || openClasses.length === 0) return null;
  const mine = my.supported ? undefined : openClasses.find((c) => c.is_member);
  return mine ? { kind: "member", classId: mine.id, name: mine.name } : { kind: "pending" };
}
