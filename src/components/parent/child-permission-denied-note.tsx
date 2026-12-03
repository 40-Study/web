import { ApiError } from "@/lib/errors";
import { CHILD_PERMISSION_DENIED_CODE } from "@/services/parent-tuition.service";

/** Ba quyền xem con tự bật/tắt cho từng phụ huynh (cờ `can_view_*` của liên kết). */
export type ChildViewPermission = "progress" | "grades" | "attendance";

export const CHILD_PERMISSION_DENIED_TEXT: Record<ChildViewPermission, string> = {
  progress: "Con chưa cấp quyền xem tiến độ học tập",
  grades: "Con chưa cấp quyền xem điểm số",
  attendance: "Con chưa cấp quyền xem điểm danh và chuyên cần",
};

/** Backend từ chối vì CON đã tắt quyền xem mục này (403 ERR_CHILD_PERMISSION_DENIED), không phải sự cố tải. */
export function isChildPermissionDenied(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === CHILD_PERMISSION_DENIED_CODE;
}

/**
 * Thay cho khối lỗi + "Thử lại" khi con đã tắt quyền xem: thử lại không đổi được gì, và đây không phải lỗi của
 * hệ thống. Hiện cả khi còn dữ liệu cache từ trước lúc con tắt quyền (không tiếp tục phơi dữ liệu cũ).
 */
export function ChildPermissionDeniedNote({
  permission,
  text = CHILD_PERMISSION_DENIED_TEXT[permission],
  compact = false,
}: {
  permission: ChildViewPermission;
  /** Câu riêng khi mục bị ẩn không trùng tên quyền (vd. thời khoá biểu ẩn theo quyền chuyên cần). */
  text?: string;
  /** Widget nhỏ trên thẻ trang chủ: một dòng chữ nhỏ. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {text}.
      </p>
    );
  }
  return (
    <div role="status" className="py-8 text-center">
      <p className="text-sm font-medium text-foreground">{text}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Con có thể bật lại quyền này trong Cài đặt, mục Gia đình của tài khoản con.
      </p>
    </div>
  );
}
