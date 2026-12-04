/**
 * Câu báo lỗi khi giảng viên "Bắt đầu và vào phòng" thất bại, theo LÝ DO backend gửi trong `reason` (503
 * ERR_LIVE_UNAVAILABLE / 502 ERR_LIVE_ROOM_FAILED), thay cho câu chung "Dịch vụ học trực tuyến hiện chưa sẵn sàng".
 * `adminHint` là gợi ý cho quản trị viên (biến môi trường cần kiểm tra), CHỈ hiện cho quản trị viên hệ thống, không lộ
 * giá trị cấu hình.
 */
import { ApiError } from "@/lib/errors";
import { getErrorMessage } from "@/lib/error-messages";

export interface LiveStartErrorMessage {
  message: string;
  adminHint?: string;
}

/** Lý do trong body lỗi của POST /livestream/:id/start (và /join). */
export const LIVEKIT_REASON = {
  notConfigured: "LIVEKIT_NOT_CONFIGURED",
  unreachable: "LIVEKIT_UNREACHABLE",
  requestFailed: "LIVEKIT_REQUEST_FAILED",
  authFailed: "LIVEKIT_AUTH_FAILED",
} as const;

const BY_REASON: Record<string, LiveStartErrorMessage> = {
  [LIVEKIT_REASON.unreachable]: {
    message: "Máy chủ phòng học (LiveKit) không kết nối được nên chưa mở được phòng. Buổi học vẫn giữ lịch, hãy thử lại sau ít phút.",
    adminHint:
      "Gợi ý cho quản trị viên: kiểm tra LiveKit đang chạy và LIVEKIT_NODE_IP / LIVEKIT_NODE_PORT của backend trỏ đúng tới nó (backend chạy trực tiếp trên máy thì thường là localhost).",
  },
  [LIVEKIT_REASON.notConfigured]: {
    message: "Hệ thống chưa cấu hình máy chủ phòng học (LiveKit) nên chưa mở được phòng.",
    adminHint:
      "Gợi ý cho quản trị viên: đặt LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_NODE_IP, LIVEKIT_NODE_PORT cho backend rồi khởi động lại.",
  },
  [LIVEKIT_REASON.requestFailed]: {
    message: "Máy chủ phòng học (LiveKit) từ chối yêu cầu mở phòng. Hãy thử lại sau ít phút.",
    adminHint: "Gợi ý cho quản trị viên: kiểm tra LIVEKIT_API_KEY / LIVEKIT_API_SECRET của backend khớp với cấu hình LiveKit.",
  },
  [LIVEKIT_REASON.authFailed]: {
    message: "Máy chủ phòng học (LiveKit) từ chối khoá truy cập của hệ thống nên chưa mở được phòng. Hãy báo quản trị viên.",
    adminHint: "Gợi ý cho quản trị viên: LIVEKIT_API_KEY / LIVEKIT_API_SECRET của backend không khớp với cấu hình LiveKit.",
  },
};

export function liveStartErrorMessage(error: unknown): LiveStartErrorMessage {
  const reason = error instanceof ApiError ? error.responseBody?.reason : undefined;
  if (typeof reason === "string" && BY_REASON[reason]) return BY_REASON[reason];
  return { message: getErrorMessage(error) };
}
