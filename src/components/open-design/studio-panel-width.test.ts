import { describe, expect, it } from "vitest";
import { CHAT_MIN, PANEL_DEFAULT, PANEL_MAX, autoPanelWidth } from "./studio-panel-width";

describe("autoPanelWidth", () => {
  it("màn hình thấp giữ độ rộng mặc định", () => {
    expect(autoPanelWidth(2250, 600)).toBe(PANEL_DEFAULT);
  });

  it("màn hình cao rộng ra theo chiều cao để slide 16:9 lớn dần", () => {
    const tall = autoPanelWidth(2250, 1256);
    expect(tall).toBeGreaterThan(PANEL_DEFAULT);
    expect(tall).toBeLessThanOrEqual(PANEL_MAX);
    expect(tall).toBeLessThanOrEqual(2250 * 0.6);
  });

  it("màn hình tầm 1440x900 giữ nguyên độ rộng mặc định dù cao", () => {
    expect(autoPanelWidth(1130, 756)).toBe(PANEL_DEFAULT);
    expect(autoPanelWidth(1130, 1200)).toBe(PANEL_DEFAULT);
  });

  it("luôn chừa chỗ tối thiểu cho cột hội thoại", () => {
    expect(2250 - autoPanelWidth(2250, 4000)).toBeGreaterThanOrEqual(CHAT_MIN);
    expect(1000 - autoPanelWidth(1000, 4000)).toBeGreaterThanOrEqual(CHAT_MIN);
  });

  it("chưa đo được kích thước thì dùng mặc định", () => {
    expect(autoPanelWidth(0, 0)).toBe(PANEL_DEFAULT);
  });
});
