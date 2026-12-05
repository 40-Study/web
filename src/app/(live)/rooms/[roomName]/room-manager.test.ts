import { describe, expect, it } from "vitest";
import { isManagerParticipant } from "./room-manager";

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
