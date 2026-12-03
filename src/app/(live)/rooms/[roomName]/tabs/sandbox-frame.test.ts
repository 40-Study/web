import { describe, expect, it } from "vitest";
import { computeSandboxFrame } from "./sandbox-frame";

describe("computeSandboxFrame", () => {
  it("1440x900: giữ cỡ 1000x700, nằm dưới tiêu đề và chừa thanh công cụ", () => {
    const f = computeSandboxFrame(1440, 900);
    expect(f.size).toEqual({ width: 1000, height: 700 });
    expect(f.position.y).toBeGreaterThanOrEqual(48);
    expect(f.position.x + f.size.width).toBeLessThanOrEqual(1440 - 76);
  });

  it("1280x720: co lại để không tràn viewport", () => {
    const f = computeSandboxFrame(1280, 720);
    expect(f.position.y + f.size.height).toBeLessThanOrEqual(720);
    expect(f.position.x + f.size.width).toBeLessThanOrEqual(1280 - 76);
  });

  it("390x844: phủ kín vùng dưới tiêu đề, không rộng hơn màn hình", () => {
    const f = computeSandboxFrame(390, 844);
    expect(f.position).toEqual({ x: 0, y: 48 });
    expect(f.size.width).toBe(390);
    expect(f.position.y + f.size.height).toBeLessThanOrEqual(844);
  });
});
