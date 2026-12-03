import { describe, expect, it } from "vitest";
import { assignedClasses, isSubstituteOnlyClass } from "@/lib/class-teacher-role";

describe("class-teacher-role", () => {
  it("chỉ teacher_role substitute là lớp dạy thay; backend cũ (không có trường) coi là lớp được phân công", () => {
    expect(isSubstituteOnlyClass({ teacher_role: "substitute" })).toBe(true);
    expect(isSubstituteOnlyClass({ teacher_role: "primary" })).toBe(false);
    expect(isSubstituteOnlyClass({ teacher_role: "assistant" })).toBe(false);
    expect(isSubstituteOnlyClass({})).toBe(false);
  });

  it("assignedClasses bỏ lớp dạy thay, giữ thứ tự", () => {
    const rows = [{ id: "a", teacher_role: "primary" }, { id: "b", teacher_role: "substitute" }, { id: "c" }];
    expect(assignedClasses(rows).map((r) => r.id)).toEqual(["a", "c"]);
  });
});
