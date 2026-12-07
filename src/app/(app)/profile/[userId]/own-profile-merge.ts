import type { User } from "@/components/profile";
import type { UserResponseDto } from "@/services/auth.service";

export interface OwnProfileContact {
  email?: string;
  phone?: string;
  /** "YYYY-MM-DD" như backend trả. */
  dateOfBirth?: string;
}

/**
 * Hồ sơ của chính mình: GET /users/:id/public-profile chỉ là bản công khai (không có email, số điện thoại, ngày sinh) và được
 * cache 5 phút, nên ghép thêm GET /auth/me (luôn là dữ liệu đã lưu) để tên, ảnh, bio, tên đăng nhập và thông tin liên hệ đầy đủ
 * và mới. Chưa có `me` (đang tải / lỗi) thì giữ nguyên bản công khai.
 */
export function mergeOwnProfile(
  publicUser: User,
  me: UserResponseDto | undefined
): { user: User; contact: OwnProfileContact | undefined } {
  if (!me) return { user: publicUser, contact: undefined };
  const user: User = {
    ...publicUser,
    fullName: me.full_name || publicUser.fullName,
    username: me.username || publicUser.username,
    avatar: me.avatar_url || publicUser.avatar,
    bio: me.bio ?? publicUser.bio,
    email: me.email || publicUser.email,
  };
  return {
    user,
    contact: { email: me.email || undefined, phone: me.phone || undefined, dateOfBirth: me.date_of_birth || undefined },
  };
}
