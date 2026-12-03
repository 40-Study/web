import { describe, expect, it } from "vitest";
import { assignedClasses, isPendingSubstituteClass, isSubstituteOnlyClass } from "@/lib/class-teacher-role";

describe("class-teacher-role", () => {
  it("chỉ teacher_role substitute là lớp dạy thay; backend cũ (không có trường) coi là lớp được phân công", () => {
    expect(isSubstituteOnlyClass({ teacher_role: "substitute" })).toBe(true);
    expect(isSubstituteOnlyClass({ teacher_role: "primary" })).toBe(false);
    expect(isSubstituteOnlyClass({ teacher_role: "assistant" })).toBe(false);
    expect(isSubstituteOnlyClass({})).toBe(false);
  });

  it("chỉ dòng dạy thay có access_opens_at là dòng chưa mở cửa sổ", () => {
    expect(isPendingSubstituteClass({ teacher_role: "substitute", access_opens_at: "2099-01-01T08:00:00+07:00" })).toBe(true);
    expect(isPendingSubstituteClass({ teacher_role: "substitute" })).toBe(false);
    expect(isPendingSubstituteClass({ teacher_role: "primary" })).toBe(false);
  });

  it("assignedClasses bỏ lớp dạy thay, giữ thứ tự", () => {
    const rows = [{ id: "a", teacher_role: "primary" }, { id: "b", teacher_role: "substitute" }, { id: "c" }];
    expect(assignedClasses(rows).map((r) => r.id)).toEqual(["a", "c"]);
  });
});
