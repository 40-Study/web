import { describe, expect, it } from "vitest";
import { buildStudentMenuItems, groupStudentMenuItems } from "./student-menu";

describe("buildStudentMenuItems — mục Thảo luận", () => {
  const items = buildStudentMenuItems("/home", "Gia đình");
  const discussions = items.find((i) => i.href === "/discussions");

  it("có mục Thảo luận trong nhóm Giao lưu", () => {
    expect(discussions).toMatchObject({ label: "Thảo luận", group: "social" });
    const social = groupStudentMenuItems(items).find((g) => g.key === "social");
    expect(social?.items.map((i) => i.href)).toContain("/discussions");
  });

  it("chỉ học viên thấy (menu phụ huynh và khách giữ nguyên)", () => {
    expect(discussions?.roles).toEqual(["STUDENT"]);
  });
});
