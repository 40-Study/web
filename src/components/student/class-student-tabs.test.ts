import { describe, expect, it } from "vitest";
import { CLASS_STUDENT_TABS, parseClassStudentTab } from "./class-student-tabs";

describe("parseClassStudentTab", () => {
  it("giá trị hợp lệ giữ nguyên, kể cả tab live đổi nhãn", () => {
    for (const t of CLASS_STUDENT_TABS) expect(parseClassStudentTab(t.value)).toBe(t.value);
    expect(CLASS_STUDENT_TABS.find((t) => t.value === "live")?.label).toBe("Buổi live & bản ghi");
  });

  it("giá trị đồng nghĩa dẫn về tab live", () => {
    expect(parseClassStudentTab("recordings")).toBe("live");
    expect(parseClassStudentTab("recording")).toBe("live");
  });

  it("vắng hoặc lạ (kể cả khoá của Object.prototype): Tổng quan", () => {
    expect(parseClassStudentTab(null)).toBe("overview");
    expect(parseClassStudentTab(undefined)).toBe("overview");
    expect(parseClassStudentTab("xyz")).toBe("overview");
    expect(parseClassStudentTab("constructor")).toBe("overview");
  });
});
