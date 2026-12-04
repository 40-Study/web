import { MeetApiError } from "@/lib/meet/api";

/**
 * Gói `share_response` (topic "whiteboard") host gửi cho học sinh sau khi xử lý "Xin chia sẻ màn hình".
 *
 * - `target`: identity LiveKit của học sinh xin (= user id, lấy từ `participant.identity` thật của gói `share_request`).
 *   Học sinh khớp theo identity — trước đây khớp theo tên hiển thị nên hai học sinh trùng tên cùng nhận phản hồi.
 * - `status`: `approved` | `rejected` (giáo viên từ chối) | `error` (giáo viên đồng ý nhưng hệ thống không cấp được quyền).
 *   Tách `error` khỏi `rejected` để học sinh không thấy "Giáo viên chưa cho phép" khi lỗi là ở máy chủ.
 * - `approved`: giữ cho client cũ chỉ đọc boolean.
 */
export type ShareResponseStatus = "approved" | "rejected" | "error";

export interface ShareResponsePayload {
  type: "share_response";
  name: string;
  target?: string;
  approved: boolean;
  status: ShareResponseStatus;
  reason?: string;
}

export interface ShareOutcome {
  status: ShareResponseStatus;
  reason?: string;
}

export function buildShareResponse(input: {
  name: string;
  target?: string | null;
  status: ShareResponseStatus;
  reason?: string;
}): ShareResponsePayload {
  const payload: ShareResponsePayload = {
    type: "share_response",
    name: input.name,
    approved: input.status === "approved",
    status: input.status,
  };
  if (input.target) payload.target = input.target;
  if (input.reason) payload.reason = input.reason;
  return payload;
}

/**
 * Gói phản hồi có dành cho mình không. Có `target` thì chỉ so identity (không bao giờ so tên); gói cũ không có `target`
 * thì mới rơi về so tên hiển thị như trước.
 */
export function isShareResponseForMe(
  data: { target?: unknown; name?: unknown },
  me: { identity?: string | null; name?: string | null }
): boolean {
  if (typeof data.target === "string" && data.target) {
    return !!me.identity && data.target === me.identity;
  }
  return !!me.name && data.name === me.name;
}

/** Đọc trạng thái từ gói (chấp nhận gói cũ chỉ có `approved`). */
export function readShareOutcome(data: { status?: unknown; approved?: unknown; reason?: unknown }): ShareOutcome {
  const status: ShareResponseStatus =
    data.status === "approved" || data.status === "rejected" || data.status === "error"
      ? data.status
      : data.approved
        ? "approved"
        : "rejected";
  const reason = typeof data.reason === "string" && data.reason.trim() ? data.reason.trim().slice(0, 200) : undefined;
  return reason ? { status, reason } : { status };
}

/**
 * Lý do đọc được khi gọi `screenshare/start` thất bại, để gửi kèm cho học sinh và hiện cho giáo viên.
 * Backend đặt câu tiếng Việt ở `message` (MeetApiError.code) với lỗi LiveKit/không tìm thấy; với 403 `message` là mã cố định
 * nên tự diễn giải. Mã kỹ thuật (VIẾT_HOA_GẠCH_DƯỚI) không hiện cho người dùng.
 */
export function shareGrantFailureReason(err: unknown): string | undefined {
  if (!(err instanceof MeetApiError)) return undefined;
  if (err.status === 403) return "Giáo viên không có quyền duyệt chia sẻ màn hình trong buổi này.";
  const text = err.code?.trim();
  if (!text || /^[A-Z0-9_]+$/.test(text) || text === "Validation failed") return undefined;
  return text.slice(0, 200);
}
