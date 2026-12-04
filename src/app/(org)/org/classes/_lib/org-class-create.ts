/**
 * Luật và câu lỗi của hộp "Tạo lớp" ở khu tổ chức (GD1 W1c). Backend: POST /api/classes kèm `organization_id`
 * (CreateClassDTO: name bắt buộc, max_students >= 1 nếu có). Chỉ kiểm ở máy cho đỡ một vòng gọi; backend vẫn là nơi quyết định.
 */
import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";

export const ORG_CLASS_NAME_MIN = 2;
export const ORG_CLASS_NAME_MAX = 255;

export function validateOrgClassName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Hãy nhập tên lớp.";
  if (trimmed.length < ORG_CLASS_NAME_MIN || trimmed.length > ORG_CLASS_NAME_MAX)
    return `Tên lớp cần từ ${ORG_CLASS_NAME_MIN} đến ${ORG_CLASS_NAME_MAX} ký tự.`;
  return null;
}

export const ORG_CLASS_FEE_LOCKED_MESSAGE =
  "Tổ chức đang quá hạn phí sàn nên chỉ xem được. Gia hạn phí sàn để tạo lớp mới.";

/**
 * 403 không mang `code` riêng (trừ phí sàn): backend chặn người tạo lớp không gắn khoá mà chưa có hồ sơ giảng viên bằng
 * message "only teachers can create classes" (ErrNotTeacher), kể cả khi có ORG_CLASSES_MANAGE. Tách riêng để người dùng
 * biết đó không phải do thiếu quyền tổ chức.
 */
function isNotTeacherError(error: ApiError): boolean {
  const raw = `${error.message} ${String(error.responseBody?.message ?? "")}`.toLowerCase();
  return raw.includes("only teachers can create classes");
}

export function isOrgFeeExpiredError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED";
}

export function describeOrgClassCreateError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "PLATFORM_FEE_EXPIRED") return ORG_CLASS_FEE_LOCKED_MESSAGE;
    if (error.status === 403) {
      if (isNotTeacherError(error))
        return "Tài khoản của bạn chưa có hồ sơ giảng viên nên chưa tạo được lớp. Hãy nhờ giảng viên của tổ chức tạo lớp, rồi gán người dạy ở trang lớp.";
      return "Bạn không có quyền tạo lớp trong tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức.";
    }
    if (error.code === "ERR_VALIDATION")
      return `Thông tin lớp chưa hợp lệ. Hãy kiểm tra tên lớp (${ORG_CLASS_NAME_MIN}–${ORG_CLASS_NAME_MAX} ký tự) và số học viên tối đa.`;
    // 400 khác (body không đọc được, tổ chức không còn...): dữ liệu trên trang có thể đã cũ.
    if (error.status === 400) return "Chưa tạo được lớp, hãy tải lại trang và thử lại.";
  }
  return getErrorMessage(error, "Chưa tạo được lớp. Hãy thử lại.");
}
