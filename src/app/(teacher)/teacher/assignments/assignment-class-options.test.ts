import { describe, expect, it } from "vitest";
import { manageableClassesForCourse, sessionsOfClass } from "./assignment-class-options";

describe("manageableClassesForCourse", () => {
  const rows = [
    { id: "a", course_id: "c1", can_manage: true },
    { id: "b", course_id: "c1", can_manage: false },
    { id: "c", course_id: "c1" },
    { id: "d", course_id: "c1", can_manage: true, access_opens_at: "2026-12-10T08:00:00+07:00" },
    { id: "e", course_id: "c2", can_manage: true },
  ];

  it("giữ lớp của khoá có can_manage, bỏ lớp không quyền / dạy thay chưa mở / khoá khác", () => {
    expect(manageableClassesForCourse(rows, "c1").map((c) => c.id)).toEqual(["a"]);
  });

  it("chưa chọn khoá thì không có lớp", () => {
    expect(manageableClassesForCourse(rows, "")).toEqual([]);
  });
});

describe("sessionsOfClass", () => {
  const sessions = [{ id: "s1", class_id: "a" }, { id: "s2", class_id: "b" }, { id: "s3" }];

  it("chỉ giữ buổi của lớp đã chọn", () => {
    expect(sessionsOfClass(sessions, "a").map((s) => s.id)).toEqual(["s1"]);
  });

  it("chưa chọn lớp thì không có buổi", () => {
    expect(sessionsOfClass(sessions, "")).toEqual([]);
  });
});
