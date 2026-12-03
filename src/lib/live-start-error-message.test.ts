import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { liveStartErrorMessage } from "./live-start-error-message";

const backendMessage = "Dịch vụ học trực tuyến hiện chưa sẵn sàng. Vui lòng thử lại sau hoặc liên hệ quản trị viên.";
const apiError = (status: number, code: string, reason?: string) =>
  new ApiError(status, code, backendMessage, undefined, reason ? { code, reason, message: backendMessage } : undefined);

describe("liveStartErrorMessage", () => {
  it("503 LIVEKIT_UNREACHABLE: nói rõ máy chủ phòng học không kết nối được + gợi ý LIVEKIT_NODE_IP cho quản trị viên", () => {
    const m = liveStartErrorMessage(apiError(503, "ERR_LIVE_UNAVAILABLE", "LIVEKIT_UNREACHABLE"));
    expect(m.message).toContain("Máy chủ phòng học (LiveKit) không kết nối được");
    expect(m.adminHint).toContain("LIVEKIT_NODE_IP");
  });

  it("503 LIVEKIT_NOT_CONFIGURED: chưa cấu hình + gợi ý các biến môi trường", () => {
    const m = liveStartErrorMessage(apiError(503, "ERR_LIVE_UNAVAILABLE", "LIVEKIT_NOT_CONFIGURED"));
    expect(m.message).toContain("chưa cấu hình");
    expect(m.adminHint).toContain("LIVEKIT_API_KEY");
  });

  it("502 LIVEKIT_REQUEST_FAILED: LiveKit từ chối + gợi ý khoá/secret", () => {
    const m = liveStartErrorMessage(apiError(502, "ERR_LIVE_ROOM_FAILED", "LIVEKIT_REQUEST_FAILED"));
    expect(m.message).toContain("từ chối");
    expect(m.adminHint).toContain("LIVEKIT_API_SECRET");
  });

  it("không có reason (backend cũ) hay lỗi khác: câu chung như trước, không có gợi ý", () => {
    expect(liveStartErrorMessage(apiError(503, "ERR_LIVE_UNAVAILABLE"))).toEqual({ message: backendMessage });
    const conflict = new ApiError(409, "UNKNOWN", "Buổi học đã bắt đầu hoặc đã kết thúc");
    expect(liveStartErrorMessage(conflict).adminHint).toBeUndefined();
  });
});
