import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { isAlreadyEndedError, isSessionEndedPacket, SESSION_ENDED_TOPIC } from "./session-ended";

const encode = (v: unknown) => new TextEncoder().encode(typeof v === "string" ? v : JSON.stringify(v));

describe("session-ended", () => {
  it("chỉ 409 ERR_LIVE_ALREADY_ENDED là 'đã kết thúc'", () => {
    expect(isAlreadyEndedError(new ApiError(409, "ERR_LIVE_ALREADY_ENDED", "x"))).toBe(true);
    expect(isAlreadyEndedError(new ApiError(409, "ERR_LIVE_NOT_STARTED", "x"))).toBe(false);
    expect(isAlreadyEndedError(new ApiError(409, "UNKNOWN", "x"))).toBe(false);
    expect(isAlreadyEndedError(new Error("x"))).toBe(false);
  });

  it("nhận gói session_ended của máy chủ (không có người gửi)", () => {
    const payload = encode({ type: "session_ended", session_id: "s1" });
    expect(isSessionEndedPacket(payload, SESSION_ENDED_TOPIC, undefined)).toBe(true);
  });

  it("bỏ gói do người trong phòng tự phát, sai topic hoặc hỏng", () => {
    const payload = encode({ type: "session_ended" });
    expect(isSessionEndedPacket(payload, SESSION_ENDED_TOPIC, "student-2")).toBe(false);
    expect(isSessionEndedPacket(payload, "whiteboard", undefined)).toBe(false);
    expect(isSessionEndedPacket(encode("not json"), SESSION_ENDED_TOPIC, undefined)).toBe(false);
    expect(isSessionEndedPacket(encode({ type: "other" }), SESSION_ENDED_TOPIC, undefined)).toBe(false);
  });
});
