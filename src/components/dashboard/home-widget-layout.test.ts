import { describe, expect, it } from "vitest";
import { DEFAULT_HOME_LAYOUT, readHomeLayout, serializeHomeLayout } from "@/components/dashboard/home-widget-layout";

describe("readHomeLayout", () => {
  it("chưa lưu gì: bố cục mặc định, 'Hôm nay' đứng đầu, không có 'Truy cập nhanh'", () => {
    const layout = readHomeLayout(null);
    expect(layout).toEqual(DEFAULT_HOME_LAYOUT);
    expect(layout[0]).toBe("today");
    expect(layout).not.toContain("shortcuts");
  });

  it("bố cục v1 đã lưu (mảng id cũ) được giữ thứ tự, chỉ chèn 'Hôm nay' đầu và 'Bài tập cần làm' sau 'Tiếp tục học'", () => {
    const saved = JSON.stringify(["courses", "continue", "shortcuts", "xp"]);
    expect(readHomeLayout(saved)).toEqual(["today", "courses", "continue", "due-assignments", "shortcuts", "xp"]);
  });

  it("bố cục v1 không có 'Tiếp tục học': 'Bài tập cần làm' đứng sau 'Hôm nay'", () => {
    expect(readHomeLayout(JSON.stringify(["xp", "streak"]))).toEqual(["today", "due-assignments", "xp", "streak"]);
  });

  it("bố cục v1 bỏ id lạ và trùng", () => {
    expect(readHomeLayout(JSON.stringify(["xp", "xp", "gone"]))).toEqual(["today", "due-assignments", "xp"]);
  });

  it("bố cục v1 rỗng (người dùng đã bỏ hết widget): chỉ thêm hai widget mới, không trả về mặc định", () => {
    expect(readHomeLayout(JSON.stringify([]))).toEqual(["today", "due-assignments"]);
  });

  it("bố cục v2 rỗng: giữ rỗng", () => {
    expect(readHomeLayout(serializeHomeLayout([]))).toEqual([]);
  });

  it("bố cục v2: dùng nguyên, widget người dùng đã bỏ không bị chèn lại", () => {
    expect(readHomeLayout(serializeHomeLayout(["continue", "xp"]))).toEqual(["continue", "xp"]);
  });

  it("dữ liệu hỏng: về mặc định", () => {
    expect(readHomeLayout("{not json")).toEqual(DEFAULT_HOME_LAYOUT);
    expect(readHomeLayout(JSON.stringify({ version: 3 }))).toEqual(DEFAULT_HOME_LAYOUT);
  });
});
