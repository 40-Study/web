/**
 * Mô hình form thông tin khoá học — dùng CHUNG cho trang tạo khoá và trang sửa khoá
 * (QA vòng 2, D1: trang /edit trước đây chỉ redirect, giáo viên không sửa được mô tả/giá/ảnh).
 */

import type { ApiCourse, UpdateCourseDTO } from "@/services/course.service";
import { DEFAULT_DELIVERY_MODE, normalizeDeliveryMode, type DeliveryMode } from "@/lib/course-delivery-mode";

/** Mặc định của backend (`courses.min_video_pct`). */
export const DEFAULT_MIN_VIDEO_PCT = 90;

/** Câu báo lỗi ô "% xem video tối thiểu" — backend validate min=1,max=100. */
export const MIN_VIDEO_PCT_ERROR = "% xem video tối thiểu phải là số nguyên từ 1 đến 100.";

/** `text` (đã trim) là số nguyên 1..100. Trả câu lỗi hoặc null. Chỉ nhận chữ số: loại "1e1", "-5", "90.5". */
export function validateMinVideoPct(text: string): string | null {
  const t = text.trim();
  return /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= 100 ? null : MIN_VIDEO_PCT_ERROR;
}

export const LEVELS = [
  { value: "all", label: "Tất cả trình độ" },
  { value: "beginner", label: "Người mới bắt đầu" },
  { value: "intermediate", label: "Trung cấp" },
  { value: "advanced", label: "Nâng cao" },
];

export interface CourseFormData {
  title: string;
  category_id: string;
  level: string;
  /** Hình thức học: tự học (mặc định) hoặc học theo lớp. */
  delivery_mode: DeliveryMode;
  short_description: string;
  // Hình ảnh & mô tả
  thumbnail_file: File | null;
  thumbnail_preview: string;
  thumbnail_url: string;
  preview_video_file: File | null;
  preview_video_url: string;
  video_upload_id: string;
  description: string;
  objectives: string[];
  requirements: string[];
  target_audience: string[];
  // Giá
  is_free: boolean;
  price: string;
  discount_price: string;
  discount_expires_at: string;
  // Khác
  language: string;
  tag_ids: string[];
  // Cài đặt học tập (chỉ form sửa; backend CreateCourseDTO không nhận)
  /** Học tuần tự: bài sau chỉ mở khi hoàn thành bài trước. */
  sequential: boolean;
  /** % thời lượng video tối thiểu để tính hoàn thành bài (1..100), giữ dạng chuỗi như các ô số khác. */
  min_video_pct: string;
}

export const initialCourseFormData: CourseFormData = {
  title: "",
  category_id: "",
  level: "all",
  delivery_mode: DEFAULT_DELIVERY_MODE,
  short_description: "",
  thumbnail_file: null,
  thumbnail_preview: "",
  thumbnail_url: "",
  preview_video_file: null,
  preview_video_url: "",
  video_upload_id: "",
  description: "",
  objectives: [""],
  requirements: [""],
  target_audience: [""],
  is_free: false,
  price: "",
  discount_price: "",
  discount_expires_at: "",
  language: "vi",
  tag_ids: [],
  sequential: false,
  min_video_pct: String(DEFAULT_MIN_VIDEO_PCT),
};

export type UpdateCourseFormField = <K extends keyof CourseFormData>(
  key: K,
  value: CourseFormData[K]
) => void;

// Backend chỉ nhận beginner|intermediate|advanced|all_levels (UpdateCourseDTO validate oneof);
// form dùng "all" cho nhãn "Tất cả trình độ".
const API_ALL_LEVELS = "all_levels";

/** Giá trị `level` gửi backend từ lựa chọn của form ("all" -> "all_levels"); dùng chung trang tạo và trang sửa. */
export function toApiLevel(formLevel: string): string {
  return formLevel === "all" ? API_ALL_LEVELS : formLevel;
}

/** Câu báo lỗi khi khoá "Có phí" chưa có giá bán hợp lệ. */
export const PRICE_REQUIRED_ERROR = "Vui lòng nhập giá bán lớn hơn 0 hoặc chọn Miễn phí.";

/** Trần giá (VNĐ), khớp hợp đồng C13: backend trả 400 `ERR_VALIDATION` ngoài 0..1.000.000.000. */
export const MAX_COURSE_PRICE = 1_000_000_000;

/** Giá phải là số VNĐ nguyên (Q7-T02/T03): không phần thập phân, không "1e3", không số âm, không quá trần. */
export const PRICE_FORMAT_ERROR = "Giá phải là số tiền VNĐ nguyên, tối đa 1.000.000.000.";

/** `text` (đã trim) là số nguyên không âm trong 0..MAX_COURSE_PRICE. Chỉ nhận chữ số: loại "1e3", "-3", "1000.5". */
function isWholeVnd(text: string): boolean {
  return /^\d+$/.test(text) && Number(text) <= MAX_COURSE_PRICE;
}

/** Khoá "Có phí" phải có giá bán nguyên > 0 và <= trần (khoá miễn phí luôn hợp lệ). Trả câu lỗi hoặc null. */
export function validatePrice(form: Pick<CourseFormData, "is_free" | "price">): string | null {
  if (form.is_free) return null;
  const text = form.price.trim();
  if (text === "") return PRICE_REQUIRED_ERROR;
  const price = Number(text);
  if (!Number.isFinite(price) || price <= 0) return PRICE_REQUIRED_ERROR;
  return isWholeVnd(text) ? null : PRICE_FORMAT_ERROR;
}

/** Câu báo lỗi giá khuyến mãi — khớp quy tắc backend: 0 < discount_price < price (DISCOUNT_PRICE_INVALID). */
export const DISCOUNT_PRICE_ERROR = "Giá khuyến mãi phải lớn hơn 0 và thấp hơn giá bán.";

/**
 * Kiểm giá khuyến mãi của form theo đúng quy tắc backend (0 < giá khuyến mãi < giá bán).
 * Trả câu lỗi, hoặc null khi hợp lệ. Ô khuyến mãi để trống (hoặc khoá miễn phí) là hợp lệ: không có
 * khuyến mãi. Số 0 KHÔNG phải cách xoá khuyến mãi — để trống ô. Dùng chung trang tạo, trang sửa và
 * ô nhập ở bước "Cài đặt giá" để cả ba cùng một luật.
 */
export function validateDiscountPrice(form: Pick<CourseFormData, "is_free" | "price" | "discount_price">): string | null {
  const text = form.discount_price.trim();
  if (form.is_free || text === "") return null;
  const discount = Number(text);
  const price = Number(form.price);
  if (Number.isFinite(discount) && discount > 0 && !isWholeVnd(text)) return PRICE_FORMAT_ERROR;
  if (!Number.isFinite(discount) || discount <= 0) return DISCOUNT_PRICE_ERROR;
  if (!Number.isFinite(price) || discount >= price) return DISCOUNT_PRICE_ERROR;
  return null;
}

/** Giá trị số từ API có thể là chuỗi decimal ("1200000.00") — "" khi không có/không hợp lệ. */
function numberText(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : "";
}

/** "2026-10-01T10:00:00+07:00" -> "2026-10-01T10:00" theo giờ máy (đúng định dạng input datetime-local). */
function toDateTimeLocal(iso: string | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Danh sách rỗng vẫn cần 1 ô trống để người dùng nhập. */
function editableList(list: string[] | undefined): string[] {
  return list && list.length > 0 ? [...list] : [""];
}

/** Điền sẵn form sửa từ khoá hiện có. */
export function courseToFormData(course: ApiCourse): CourseFormData {
  return {
    ...initialCourseFormData,
    title: course.title ?? "",
    category_id: course.category_id ?? course.category?.id ?? "",
    level: !course.level || course.level === API_ALL_LEVELS ? "all" : course.level,
    // Backend chưa có trường -> tự học (hành vi cũ).
    delivery_mode: normalizeDeliveryMode(course.delivery_mode),
    short_description: course.short_description ?? "",
    thumbnail_preview: course.thumbnail_url ?? "",
    thumbnail_url: course.thumbnail_url ?? "",
    preview_video_url: course.preview_video_url ?? "",
    description: course.description ?? "",
    objectives: editableList(course.objectives),
    requirements: editableList(course.requirements),
    target_audience: editableList(course.target_audience),
    is_free: !!course.is_free,
    price: course.is_free ? "" : numberText(course.price),
    discount_price: numberText(course.discount_price),
    discount_expires_at: toDateTimeLocal(course.discount_expires_at),
    language: course.language || "vi",
    tag_ids: (course.tags ?? []).map((t) => t.id),
    sequential: !!course.sequential,
    min_video_pct: String(course.min_video_pct || DEFAULT_MIN_VIDEO_PCT),
  };
}

export type CourseUpdateResult = { payload: UpdateCourseDTO; error?: undefined } | { payload?: undefined; error: string };

/**
 * Dựng body PUT /courses/:id từ form sửa.
 *
 * Chuỗi rỗng được GỬI (không `|| undefined`): người dùng xoá trắng mô tả thì phải lưu rỗng —
 * cùng lớp lỗi với D5 (tiểu sử). Backend coi field vắng mặt là "giữ nguyên".
 *
 * Giá khuyến mãi có 3 trạng thái ở backend: vắng mặt = giữ nguyên, `null` = XOÁ (kèm hạn khuyến
 * mãi), số = đặt giá mới. Ô trống khi khoá ĐANG có khuyến mãi (hoặc chuyển sang miễn phí) => gửi
 * `null`; ô trống khi vốn không có khuyến mãi => không gửi gì. Không dùng 0 để "xoá": nó biến giá
 * phải trả thành 0đ.
 */
export function buildCourseUpdatePayload(form: CourseFormData, original: ApiCourse): CourseUpdateResult {
  const title = form.title.trim();
  if (title.length < 2) return { error: "Tên khoá học tối thiểu 2 ký tự." };

  const priceError = validatePrice(form);
  if (priceError) return { error: priceError };
  const price = form.is_free ? 0 : Number(form.price);

  const hadDiscount = numberText(original.discount_price) !== "";
  const discountText = form.is_free ? "" : form.discount_price.trim();
  const clearDiscount = hadDiscount && discountText === "";
  const discountError = validateDiscountPrice(form);
  if (discountError) return { error: discountError };
  const minVideoPctError = validateMinVideoPct(form.min_video_pct);
  if (minVideoPctError) return { error: minVideoPctError };
  const discountPrice = discountText !== "" ? Number(discountText) : undefined;

  const payload: UpdateCourseDTO = {
    title,
    short_description: form.short_description,
    description: form.description,
    thumbnail_url: form.thumbnail_url,
    preview_video_url: form.preview_video_url,
    level: toApiLevel(form.level),
    delivery_mode: form.delivery_mode,
    language: form.language,
    is_free: form.is_free,
    price,
    objectives: form.objectives.map((s) => s.trim()).filter(Boolean),
    requirements: form.requirements.map((s) => s.trim()).filter(Boolean),
    target_audience: form.target_audience.map((s) => s.trim()).filter(Boolean),
    // Luôn gửi (kể cả []): backend thay toàn bộ tag khi trường có mặt, nên bỏ chọn hết thì phải gỡ hết tag.
    tag_ids: form.tag_ids,
    sequential: form.sequential,
    min_video_pct: Number(form.min_video_pct.trim()),
  };
  if (form.category_id) payload.category_id = form.category_id;
  if (clearDiscount) payload.discount_price = null;
  else if (discountPrice !== undefined) payload.discount_price = discountPrice;
  // Đang xoá khuyến mãi thì bỏ luôn hạn (backend xoá cả hai); hạn không gắn với giá nào vô nghĩa.
  if (form.discount_expires_at && !clearDiscount) payload.discount_expires_at = new Date(form.discount_expires_at).toISOString();
  return { payload };
}

/**
 * Đã chọn ảnh bìa mới mà ảnh chưa tải lên được (đang tải hoặc tải lỗi): lưu lúc này sẽ gửi `thumbnail_url` rỗng và
 * backend xoá ảnh bìa đang có, nên trang sửa khoá chặn nút Lưu.
 */
export function thumbnailPendingUpload(form: Pick<CourseFormData, "thumbnail_file" | "thumbnail_url">): boolean {
  return !!form.thumbnail_file && !form.thumbnail_url;
}

/**
 * Q4-T14: bước 2 đánh dấu "Ảnh bìa *" và "Mô tả chi tiết *" bắt buộc nhưng vẫn cho đi tiếp khi trống (chỉ bị chặn
 * lúc gửi duyệt, 422 COURSE_INCOMPLETE). Trả danh sách mục còn thiếu; ảnh đang tải lên được tính là đã có.
 */
export function missingMediaItems(formData: Pick<CourseFormData, "thumbnail_url" | "description">, thumbnailUploading: boolean): string[] {
  const missing: string[] = [];
  if (!formData.thumbnail_url && !thumbnailUploading) missing.push("ảnh bìa");
  if (!formData.description.trim()) missing.push("mô tả chi tiết");
  return missing;
}
