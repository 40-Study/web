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

export function isOrgFeeExpiredError(error: unknown): boolean {
  return error instanceof ApiError && error.code === "PLATFORM_FEE_EXPIRED";
}

export interface OrgClassCreateErrorView {
  /** Ô nào nhận câu lỗi; vắng = câu chung của hộp. */
  field?: "teacher";
  message: string;
}

/** Câu lỗi theo `code` (GD1 B1c: mọi lỗi tạo lớp đều có code), không đọc message tiếng Anh của máy chủ. */
export function describeOrgClassCreateError(error: unknown): OrgClassCreateErrorView {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "PLATFORM_FEE_EXPIRED":
        return { message: ORG_CLASS_FEE_LOCKED_MESSAGE };
      case "INVALID_PRIMARY_TEACHER":
        return {
          field: "teacher",
          message: "Người này không còn là giảng viên đang hoạt động của tổ chức. Chọn người khác hoặc để gán sau.",
        };
      case "PRIMARY_TEACHER_FORBIDDEN":
        return {
          field: "teacher",
          message: "Bạn không có quyền chọn giảng viên chính khi tạo lớp. Để trống rồi gán giảng viên ở trang lớp.",
        };
      case "NOT_ORG_MEMBER":
      case "NOT_TEACHER":
        return { message: "Bạn không có quyền tạo lớp trong tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức." };
      case "ORG_NOT_FOUND":
        return { message: "Không tìm thấy tổ chức. Hãy tải lại trang rồi thử lại." };
      case "ERR_VALIDATION":
        return {
          message: `Thông tin lớp chưa hợp lệ. Hãy kiểm tra tên lớp (${ORG_CLASS_NAME_MIN}–${ORG_CLASS_NAME_MAX} ký tự) và số học viên tối đa.`,
        };
    }
    // 400 khác (body không đọc được...): dữ liệu trên trang có thể đã cũ.
    if (error.status === 400) return { message: "Chưa tạo được lớp, hãy tải lại trang và thử lại." };
    if (error.status === 403)
      return { message: "Bạn không có quyền tạo lớp trong tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức." };
  }
  return { message: getErrorMessage(error, "Chưa tạo được lớp. Hãy thử lại.") };
}
