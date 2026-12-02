/**
 * Câu tiếng Việt cho mã lỗi contract C3 (ghi hình live, đóng băng chuỗi, đổi quà). Backend trả mã ở cả `code` lẫn
 * `error`; interceptor api-client giữ `code` trên ApiError (và `message` lại là mã, vì extractErrorMessage ưu tiên
 * field `error`), nên luôn dịch theo `code`, không hiện message thô.
 */

import { ApiError } from "@/lib/errors";

export const LIVE_GAME_ERROR_MESSAGES: Record<string, string> = {
  RECORDING_ACTIVE: "Buổi học đang được ghi hình rồi.",
  RECORDING_UNAVAILABLE: "Chức năng ghi hình chưa được bật trên máy chủ. Liên hệ quản trị viên.",
  RECORDING_URL_INVALID: "Link không hợp lệ: chỉ nhận link https từ nguồn được phép.",
  RECORDING_NO_SOURCE: "Bản ghi này không có link ngoài để lưu về.",
  RECORDING_SESSION_NOT_ENDED: "Buổi học chưa kết thúc nên chưa thêm bản ghi từ link được.",
  RECORDING_IMPORT_PENDING: "Bản ghi đang được lưu về hệ thống, chờ xong rồi mới xoá được.",
  RECORDING_NOT_EXTERNAL: "Chỉ xoá được bản ghi thêm bằng link ngoài.",
  RECORDING_IMPORT_BUSY: "Hệ thống đang lưu bản ghi khác, thử lại sau ít phút.",
  RECORDING_LIMIT_REACHED: "Buổi học đã đủ số bản ghi từ link cho phép.",
  CLASS_ARCHIVED: "Lớp đã được lưu trữ nên không thay đổi được nữa.",
  LIVESTREAM_STATE_CONFLICT: "Chỉ ghi hình được khi buổi học đang diễn ra.",
  NOT_SESSION_HOST: "Chỉ giáo viên chủ trì buổi học mới bật/tắt ghi hình được.",
  NOT_SESSION_MEMBER: "Bạn không thuộc buổi học này nên không xem được bản ghi.",
  INSUFFICIENT_COINS: "Bạn không đủ xu. Nạp thêm xu rồi thử lại.",
  OUT_OF_STOCK: "Phần quà này đã hết.",
  VOUCHER_ALREADY_OWNED: "Bạn đã có voucher này trong ví.",
  REWARD_UNAVAILABLE: "Phần quà tạm ngừng đổi (voucher gốc đã tắt hoặc hết hạn).",
  COIN_WALLET_NOT_FOR_PARENT: "Tài khoản phụ huynh không dùng ví xu.",
};

/**
 * Mã lỗi ổn định của backend, hoặc null khi không phải lỗi API. 403/404 đi qua ForbiddenError/NotFoundError với
 * `code` là "FORBIDDEN"/"NOT_FOUND" khi body không có `code`, khi đó mã thật nằm ở `message` (= field `error` của body).
 */
export function liveGameErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (LIVE_GAME_ERROR_MESSAGES[error.code]) return error.code;
  if (LIVE_GAME_ERROR_MESSAGES[error.message]) return error.message;
  return error.code && error.code !== "UNKNOWN" ? error.code : null;
}

/**
 * Câu hiển thị cho người dùng. `notFound` là câu riêng cho 404 của từng màn (vd. dừng ghi khi không có bản ghi
 * đang chạy, phần quà đã bị tắt).
 */
export function liveGameErrorMessage(error: unknown, fallback: string, notFound?: string): string {
  const code = liveGameErrorCode(error);
  if (code && LIVE_GAME_ERROR_MESSAGES[code]) return LIVE_GAME_ERROR_MESSAGES[code];
  if (error instanceof ApiError) {
    if (error.status === 404 && notFound) return notFound;
    if (error.status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  }
  return fallback;
}
