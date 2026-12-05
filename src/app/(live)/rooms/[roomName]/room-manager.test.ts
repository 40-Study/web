import { describe, expect, it } from "vitest";
import { isManagerParticipant, shouldRevokeScreenShare } from "./room-manager";

describe("isManagerParticipant", () => {
  it("host là người điều hành dù token không có thuộc tính", () => {
    expect(isManagerParticipant({ identity: "h1" }, "h1")).toBe(true);
  });
  it("đồng giảng viên có thuộc tính manager do server ký thì là người điều hành", () => {
    expect(isManagerParticipant({ identity: "t2", attributes: { manager: "true" } }, "h1")).toBe(true);
  });
  it("học sinh (không thuộc tính) và người chưa xác định không phải người điều hành", () => {
    expect(isManagerParticipant({ identity: "s1", attributes: {} }, "h1")).toBe(false);
    expect(isManagerParticipant({ identity: "s1", attributes: { manager: "false" } }, null)).toBe(false);
    expect(isManagerParticipant(undefined, "h1")).toBe(false);
  });
});

describe("shouldRevokeScreenShare", () => {
  const room = [
    { identity: "host" },
    { identity: "t3", isManager: true },
    { identity: "t2", isManager: true },
    { identity: "s1" },
  ];
  const base = { hostId: "host", participants: room };

  it("host có mặt: chỉ host gọi, đồng giảng viên thì không", () => {
    expect(shouldRevokeScreenShare({ ...base, selfId: "host", selfIsManager: true })).toBe(true);
    expect(shouldRevokeScreenShare({ ...base, selfId: "t2", selfIsManager: true })).toBe(false);
    expect(shouldRevokeScreenShare({ ...base, selfId: "t3", selfIsManager: true })).toBe(false);
  });

  it("host vắng: chỉ người điều hành có identity nhỏ nhất gọi", () => {
    const participants = room.filter((p) => p.identity !== "host");
    expect(shouldRevokeScreenShare({ hostId: "host", participants, selfId: "t2", selfIsManager: true })).toBe(true);
    expect(shouldRevokeScreenShare({ hostId: "host", participants, selfId: "t3", selfIsManager: true })).toBe(false);
  });

  it("tự tính mình là người điều hành dù danh sách chưa kịp báo; học sinh và người chưa đăng nhập không gọi", () => {
    expect(shouldRevokeScreenShare({ hostId: "host", participants: [{ identity: "s1" }], selfId: "t9", selfIsManager: true })).toBe(true);
    expect(shouldRevokeScreenShare({ ...base, selfId: "s1", selfIsManager: false })).toBe(false);
    expect(shouldRevokeScreenShare({ ...base, selfId: null, selfIsManager: true })).toBe(false);
  });

  it("host chưa xác định: vẫn chọn đúng một người điều hành", () => {
    expect(shouldRevokeScreenShare({ hostId: null, participants: room, selfId: "t2", selfIsManager: true })).toBe(true);
    expect(shouldRevokeScreenShare({ hostId: null, participants: room, selfId: "t3", selfIsManager: true })).toBe(false);
  });
});
