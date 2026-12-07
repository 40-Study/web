import { describe, expect, it } from "vitest";
import { NON_CODE_ASSIGNMENT_STARTER_CODE, resolveAssignmentKind } from "./assignment-edit-kind";

describe("resolveAssignmentKind", () => {
  it("bài code thật (code mẫu thường hoặc rỗng) vẫn là code", () => {
    expect(resolveAssignmentKind("code", "print(1)")).toBe("code");
    expect(resolveAssignmentKind("code", "")).toBe("code");
    expect(resolveAssignmentKind("code", undefined)).toBe("code");
    expect(resolveAssignmentKind("code", '{"foo":"bar"}')).toBe("code");
  });

  it("backend cũ trả code cho bài khai loại trong starter_code: lấy loại khai báo", () => {
    expect(resolveAssignmentKind("code", NON_CODE_ASSIGNMENT_STARTER_CODE)).toBe("essay");
    expect(resolveAssignmentKind("code", '{"type":"multiple_choice","questions":[]}')).toBe("multiple_choice");
  });

  it("backend đã nhận ra loại bài thì giữ nguyên", () => {
    expect(resolveAssignmentKind("essay", "")).toBe("essay");
    expect(resolveAssignmentKind("multiple_choice", "print(1)")).toBe("multiple_choice");
  });
});
