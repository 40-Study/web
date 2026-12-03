/**
 * Tên event window dùng chung giữa api-client (phát) và AuthBootstrap (nghe).
 *
 * Tách file riêng vì api-client KHÔNG được import auth-session (auth-session → auth.service →
 * api-client: vòng import).
 */

/** Refresh token trả `role_changed: true` — vai trò của user vừa đổi phía server (Phase 3). */
export const AUTH_ROLE_CHANGED_EVENT = "fortex:auth-role-changed";

export interface AuthRoleChangedDetail {
  /** Vai trò active mới server gán (vd "TEACHER" sau khi hồ sơ giảng viên được duyệt). */
  activeRole: string | null;
}

/**
 * Backend trả 403 `PLATFORM_FEE_EXPIRED`: giảng viên / trung tâm hết hạn phí sàn nên mọi API trừ nhóm phí sàn và
 * đăng nhập bị khoá. api-client phát event này; PlatformFeeLockRedirect (khung giảng viên / tổ chức) nghe và chuyển
 * về trang Phí sàn.
 */
export const PLATFORM_FEE_EXPIRED_EVENT = "fortex:platform-fee-expired";
export const PLATFORM_FEE_EXPIRED_CODE = "PLATFORM_FEE_EXPIRED";
/** Học viên thao tác trên khoá / lớp của đối tác đang hết hạn phí sàn. */
export const PARTNER_FEE_EXPIRED_CODE = "PARTNER_FEE_EXPIRED";

export interface PlatformFeeExpiredDetail {
  ownerType: "TEACHER" | "ORG" | null;
  paidUntil: string | null;
}
