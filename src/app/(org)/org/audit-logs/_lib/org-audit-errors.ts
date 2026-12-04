/**
 * Lỗi của GET /organizations/:organization_id/audit-logs thành câu tiếng Việt (backend PR #257, API_DOCUMENTATION §3a).
 * 403: thiếu ORG_AUDIT_VIEW hoặc tổ chức trên URL khác tổ chức đang chọn. 400: INVALID_FILTER (bộ lọc sai) hoặc
 * INVALID_ORGANIZATION_ID. Lỗi khác giữ nguyên để QueryState dùng câu chung.
 */
import { ApiError } from "@/lib/errors";

export const ORG_AUDIT_FORBIDDEN_MESSAGE =
  "Bạn không có quyền xem nhật ký của tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức và vai trò có quyền xem nhật ký.";
export const ORG_AUDIT_INVALID_ORG_MESSAGE = "Tổ chức đang chọn không hợp lệ. Hãy chọn lại tổ chức rồi thử lại.";
export const ORG_AUDIT_BAD_FILTER_MESSAGE =
  "Bộ lọc nhật ký không hợp lệ. Hãy kiểm tra lại hành động, ID người thao tác hoặc khoảng ngày.";

export function describeOrgAuditError(error: unknown): unknown {
  if (!(error instanceof ApiError)) return error;
  if (error.status === 403) return ORG_AUDIT_FORBIDDEN_MESSAGE;
  if (error.status === 400) {
    return error.code === "INVALID_ORGANIZATION_ID" ? ORG_AUDIT_INVALID_ORG_MESSAGE : ORG_AUDIT_BAD_FILTER_MESSAGE;
  }
  return error;
}
