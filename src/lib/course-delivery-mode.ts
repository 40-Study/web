/**
 * Hình thức học của khoá (contract course-delivery-mode): `self_paced` (tự học qua video, mua là học ngay) hoặc
 * `cohort` (học theo lớp có lịch, chỉ bán khi có lớp đang mở còn chỗ). Thuần hàm/hằng, không đụng React/mạng.
 */

import { ApiError } from "@/lib/errors";

export type DeliveryMode = "self_paced" | "cohort";

export const DEFAULT_DELIVERY_MODE: DeliveryMode = "self_paced";

/** Backend cũ chưa có trường (hoặc giá trị lạ) -> `self_paced` = hành vi cũ, không chặn bán. */
export function normalizeDeliveryMode(value: unknown): DeliveryMode {
  return value === "cohort" ? "cohort" : DEFAULT_DELIVERY_MODE;
}

/** Chỉ khoá học theo lớp mới có lớp (khoá tự học không có lớp); vắng/lạ = tự học. */
export const isCohortCourse = (value: unknown) => normalizeDeliveryMode(value) === "cohort";

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  self_paced: "Tự học",
  cohort: "Học theo lớp",
};

/** Hai lựa chọn của nhóm radio "Hình thức học" ở form tạo/sửa khoá. */
export const DELIVERY_MODE_OPTIONS: { value: DeliveryMode; label: string; description: string }[] = [
  { value: "self_paced", label: DELIVERY_MODE_LABELS.self_paced, description: "học viên học qua video, mua là học ngay" },
  {
    value: "cohort",
    label: DELIVERY_MODE_LABELS.cohort,
    description: "học viên học theo lớp có lịch; chỉ bán khi có lớp đang mở",
  },
];

// ─── Mã lỗi (contract Backend 2 và 3) ───────────────────────────────────────

/** 409: khoá `cohort` chưa có lớp đang mở còn chỗ nên không thêm giỏ / mua / ghi danh được. */
export const COURSE_NO_OPEN_CLASS_CODE = "COURSE_NO_OPEN_CLASS";
/** 409: đăng ký nhận thông báo khai giảng nhưng khoá đã có lớp mở (cứ mua là được). */
export const COURSE_HAS_OPEN_CLASS_CODE = "COURSE_HAS_OPEN_CLASS";
/** 400: đăng ký nhận thông báo khai giảng cho khoá tự học. */
export const COURSE_NOT_COHORT_CODE = "COURSE_NOT_COHORT";
/** 409: đã ghi danh khoá này. */
export const ALREADY_ENROLLED_CODE = "ALREADY_ENROLLED";

export const NO_OPEN_CLASS_MESSAGE = "Khoá học chưa mở lớp, hãy đăng ký nhận thông báo khai giảng";
export const HAS_OPEN_CLASS_MESSAGE = "Khoá học vừa mở lớp, bạn có thể chọn lớp và đăng ký ngay.";
export const NOT_COHORT_MESSAGE = "Khoá học này là khoá tự học, không cần đăng ký nhận thông báo khai giảng.";
export const ALREADY_ENROLLED_MESSAGE = "Bạn đã đăng ký khoá học này";
/** 422 COURSE_NOT_COHORT khi tạo lớp: khoá tự học không có lớp. */
export const CLASS_NEEDS_COHORT_MESSAGE =
  "Khoá học này là khoá tự học nên không mở lớp. Đổi Hình thức học sang \"Học theo lớp\" rồi tạo lớp.";

const hasCode = (error: unknown, code: string): error is ApiError => error instanceof ApiError && error.code === code;

export const isNoOpenClassError = (error: unknown) => hasCode(error, COURSE_NO_OPEN_CLASS_CODE);
export const isHasOpenClassError = (error: unknown) => hasCode(error, COURSE_HAS_OPEN_CLASS_CODE);
export const isNotCohortError = (error: unknown) => hasCode(error, COURSE_NOT_COHORT_CODE);
export const isAlreadyEnrolledError = (error: unknown) => hasCode(error, ALREADY_ENROLLED_CODE);

/**
 * Khoá bị từ chối vì chưa mở lớp: `course_id` trong body lỗi nếu có, không thì khoá duy nhất của đơn/giỏ.
 * Nhiều khoá mà body không nói khoá nào -> `null` (nơi gọi dẫn về giỏ hàng thay vì đoán).
 */
export function noOpenClassCourseId(error: ApiError, candidates: { course_id: string }[]): string | null {
  const fromBody = error.responseBody?.course_id;
  if (typeof fromBody === "string" && fromBody) return fromBody;
  return candidates.length === 1 ? candidates[0].course_id : null;
}
