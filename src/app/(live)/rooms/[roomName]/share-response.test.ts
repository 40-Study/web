import { describe, expect, it } from "vitest";
import { MeetApiError } from "@/lib/meet/api";
import { buildShareResponse, isShareResponseForMe, readShareOutcome, shareGrantFailureReason } from "./share-response";

describe("share-response", () => {
  it("gói phản hồi mang identity người nhận và trạng thái riêng cho lỗi", () => {
    expect(buildShareResponse({ name: "An", target: "u1", status: "error", reason: "LiveKit lỗi" })).toEqual({
      type: "share_response",
      name: "An",
      target: "u1",
      approved: false,
      status: "error",
      reason: "LiveKit lỗi",
    });
    expect(buildShareResponse({ name: "An", target: "u1", status: "approved" }).approved).toBe(true);
    expect(buildShareResponse({ name: "An", target: null, status: "rejected" })).not.toHaveProperty("target");
  });

  it("hai học sinh trùng tên: chỉ người có đúng identity nhận phản hồi", () => {
    const pkt = buildShareResponse({ name: "Nguyễn An", target: "u1", status: "approved" });
    expect(isShareResponseForMe(pkt, { identity: "u1", name: "Nguyễn An" })).toBe(true);
    expect(isShareResponseForMe(pkt, { identity: "u2", name: "Nguyễn An" })).toBe(false);
    expect(isShareResponseForMe(pkt, { identity: null, name: "Nguyễn An" })).toBe(false);
  });

  it("gói cũ không có target thì vẫn khớp theo tên", () => {
    expect(isShareResponseForMe({ name: "An" }, { identity: "u1", name: "An" })).toBe(true);
    expect(isShareResponseForMe({ name: "Bình" }, { identity: "u1", name: "An" })).toBe(false);
  });

  it("đọc trạng thái: gói mới theo status, gói cũ theo approved, lý do được cắt gọn", () => {
    expect(readShareOutcome({ status: "error", approved: false, reason: "  Máy chủ lỗi  " })).toEqual({ status: "error", reason: "Máy chủ lỗi" });
    expect(readShareOutcome({ approved: true })).toEqual({ status: "approved" });
    expect(readShareOutcome({ approved: false })).toEqual({ status: "rejected" });
    expect(readShareOutcome({ status: "weird", approved: false, reason: 5 })).toEqual({ status: "rejected" });
  });

  it("lý do lỗi cấp quyền: câu đọc được thì giữ, mã kỹ thuật thì bỏ", () => {
    expect(shareGrantFailureReason(new MeetApiError(502, "rpc error", "Không tạo được phòng học trực tuyến."))).toBe(
      "Không tạo được phòng học trực tuyến."
    );
    expect(shareGrantFailureReason(new MeetApiError(409, "x", "LIVESTREAM_STATE_CONFLICT"))).toBeUndefined();
    expect(shareGrantFailureReason(new MeetApiError(403, "x", "NOT_SESSION_HOST"))).toMatch(/không có quyền/);
    expect(shareGrantFailureReason(new Error("boom"))).toBeUndefined();
  });
});
