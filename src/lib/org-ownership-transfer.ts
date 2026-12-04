/**
 * Chuyển quyền sở hữu tổ chức (GD0 W0d): nhãn và câu lỗi tiếng Việt dùng chung cho trang /org/settings (chủ tổ chức) và
 * trang /ownership-transfer/accept (người nhận). Rẽ nhánh theo `code`/status của backend (API_DOCUMENTATION §3c), không
 * theo câu chữ.
 */
import { ApiError, RateLimitError } from "@/lib/errors";
import {
  HAS_VIETNAMESE_DIACRITICS,
  formatWaitDuration,
  getErrorMessage,
} from "@/lib/error-messages";
import type {
  OwnershipTransferKeepAs,
  OwnershipTransferUser,
} from "@/services/org-ownership-transfer.service";

export const OWNERSHIP_TRANSFER_OTP_LENGTH = 6;

export const KEEP_AS_LABELS: Record<OwnershipTransferKeepAs, string> = {
  ORG_ADMIN: "Giữ vai Quản trị tổ chức",
  none: "Rời vai quản trị",
};

export const KEEP_AS_DESCRIPTIONS: Record<OwnershipTransferKeepAs, string> = {
  ORG_ADMIN: "Bạn vẫn quản lý tổ chức nhưng không còn là chủ.",
  none: "Bạn không còn vai quản trị nào trong tổ chức. Các vai khác (vd giảng viên) giữ nguyên.",
};

/** Trang người nhận nhập mã (nằm ngoài khu /org vì người nhận thường chưa có vai Chủ tổ chức). */
export function acceptOwnershipPath(orgId: string): string {
  return `/ownership-transfer/accept?org=${encodeURIComponent(orgId)}`;
}

export function transferUserName(user: OwnershipTransferUser): string {
  return user.full_name?.trim() || user.user_name;
}

/** Ngữ cảnh gọi: chủ tổ chức (tạo/huỷ) hay người nhận (xem/xác nhận/từ chối). */
export type OwnershipTransferRole = "owner" | "target";

const MESSAGES: Record<string, string> = {
  ORG_NOT_FOUND: "Không tìm thấy tổ chức. Có thể tổ chức đã bị xoá.",
  ORG_NOT_ACTIVE: "Tổ chức đang không hoạt động nên chưa chuyển quyền sở hữu được.",
  INVALID_ORGANIZATION_ID:
    "Liên kết tổ chức không hợp lệ. Hãy mở lại từ email hoặc chọn lại tổ chức.",
  TRANSFER_TARGET_NOT_MEMBER: "Người nhận không còn là thành viên đang hoạt động của tổ chức.",
  TRANSFER_TARGET_UNVERIFIED: "Người nhận chưa xác minh email nên chưa nhận được quyền sở hữu.",
  TRANSFER_TARGET_SELF: "Bạn không thể chuyển quyền sở hữu cho chính mình.",
  TRANSFER_TARGET_ALREADY_OWNER: "Người này đã là Chủ tổ chức.",
  TRANSFER_NOT_FOUND:
    "Không còn yêu cầu chuyển quyền nào đang chờ. Yêu cầu có thể đã hết hạn, bị huỷ hoặc được thay bằng yêu cầu mới.",
  TRANSFER_STALE:
    "Yêu cầu không còn hợp lệ vì vai trò của người chuyển hoặc người nhận đã thay đổi. Chủ tổ chức cần tạo yêu cầu mới.",
  LAST_ORG_OWNER: "Tổ chức phải luôn còn ít nhất một Chủ tổ chức.",
  PLATFORM_FEE_EXPIRED: "Tổ chức đã hết hạn phí sàn. Hãy gia hạn phí sàn rồi thử lại.",
  ERR_INVALID_OTP: "Mã xác nhận không đúng. Hãy kiểm tra email và nhập lại.",
  ERR_OTP_UNAVAILABLE: "Hệ thống mã xác nhận đang tạm gián đoạn. Hãy thử lại sau ít phút.",
  ERR_INVALID_PASSWORD: "Mật khẩu không đúng.",
  ERR_PASSWORD_REQUIRED: "Hãy nhập mật khẩu của bạn để xác nhận.",
  ORG_DEFAULT_ROLE_MISSING:
    'Tổ chức đang thiếu vai mặc định (Chủ tổ chức hoặc Quản trị tổ chức) nên chưa chuyển quyền được. Hãy liên hệ hỗ trợ, hoặc chọn "Rời vai quản trị" nếu thiếu vai Quản trị tổ chức.',
  ERR_OTP_EXPIRED:
    'Mã xác nhận đã hết hạn hoặc không còn hiệu lực. Hãy bấm "Gửi lại mã" để nhận mã mới.',
  ERR_SERVICE_UNAVAILABLE: "Hệ thống đang tạm gián đoạn. Hãy thử lại sau ít phút.",
};

/** Lỗi gắn với ô mật khẩu trong hộp xác nhận. */
export const PASSWORD_ERROR_CODES = new Set(["ERR_INVALID_PASSWORD", "ERR_PASSWORD_REQUIRED"]);

const OWNER_ONLY_MESSAGE =
  "Chỉ Chủ tổ chức mới chuyển hoặc huỷ chuyển quyền sở hữu của tổ chức này.";
const TARGET_FORBIDDEN_MESSAGE =
  "Bạn không có quyền xác nhận yêu cầu chuyển quyền của tổ chức này.";

const TOO_MANY_OTP_MESSAGES: Record<OwnershipTransferRole, string> = {
  owner: 'Bạn đã nhập sai mã quá nhiều lần nên mã đã bị huỷ. Hãy bấm "Gửi lại mã" để nhận mã mới.',
  target:
    "Bạn đã nhập sai mã quá 5 lần nên yêu cầu đã bị huỷ. Hãy nhờ Chủ tổ chức gửi lại yêu cầu mới.",
};

/** Câu backend viết cho người dùng (tiếng Việt có dấu) trong body lỗi, nếu có. */
function serverVietnameseMessage(error: ApiError): string | null {
  const message = error.responseBody?.message ?? error.serverMessage;
  return typeof message === "string" && HAS_VIETNAMESE_DIACRITICS.test(message)
    ? message.trim()
    : null;
}

export function describeOwnershipTransferError(
  error: unknown,
  role: OwnershipTransferRole
): string {
  if (error instanceof ApiError) {
    if (error.code === "ERR_OTP_TOO_MANY_ATTEMPTS") return TOO_MANY_OTP_MESSAGES[role];
    // Hai giới hạn (mỗi tổ chức, mỗi người qua mọi tổ chức) cùng mã: câu của máy chủ nói đúng giới hạn nào.
    if (error.code === "ERR_RATE_LIMITED") {
      const server = serverVietnameseMessage(error);
      if (server) return server;
    }
    const known = MESSAGES[error.code];
    if (known) return known;
    if (error.status === 400 && error.code === "ERR_VALIDATION") {
      return role === "owner"
        ? "Thông tin chưa hợp lệ. Hãy kiểm tra người nhận, cách giữ vai và mã xác nhận (6 chữ số) rồi thử lại."
        : "Mã xác nhận phải gồm đúng 6 chữ số.";
    }
    // 403 còn lại (ORG_OWNER_ONLY, hoặc 403 đồng nhất cho người không phải chủ).
    if (error.status === 403)
      return role === "owner" ? OWNER_ONLY_MESSAGE : TARGET_FORBIDDEN_MESSAGE;
    if (error.status === 404) return MESSAGES.TRANSFER_NOT_FOUND;
    if (error.status === 429) {
      const wait =
        error instanceof RateLimitError
          ? error.retryAfter
          : (error as { retryAfter?: number }).retryAfter;
      return typeof wait === "number" && wait > 0
        ? `Bạn đã gửi quá nhiều yêu cầu. Hãy thử lại sau ${formatWaitDuration(wait)}.`
        : "Bạn đã gửi quá nhiều yêu cầu. Hãy đợi ít phút rồi thử lại.";
    }
  }
  return getErrorMessage(error);
}

/** Không có yêu cầu đang chờ (GET trả 404): đây là trạng thái bình thường, không phải lỗi. */
export function isNoPendingTransfer(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.code === "TRANSFER_NOT_FOUND";
}

/** Hết hạn lúc HH:mm ngày dd/MM (giờ máy người dùng). */
export function formatTransferExpiry(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
  });
}
