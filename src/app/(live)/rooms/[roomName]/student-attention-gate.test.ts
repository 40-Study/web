import { describe, expect, it } from "vitest";
import { showStudentAttention } from "./student-attention-gate";

describe("showStudentAttention", () => {
  const student = { hostId: "host-1", isManager: false, hasActiveAssignment: false };

  it("bật cho học sinh khi đã biết host và không có bài tập đang làm", () => {
    expect(showStudentAttention(student)).toBe(true);
  });

  it("tắt cho host và trợ giảng (người điều hành)", () => {
    expect(showStudentAttention({ ...student, isManager: true })).toBe(false);
  });

  it("tắt khi học sinh đang làm bài tập trong lớp, để quiz không đè lên bài", () => {
    expect(showStudentAttention({ ...student, hasActiveAssignment: true })).toBe(false);
  });

  it("tắt khi chưa biết host (fail closed)", () => {
    expect(showStudentAttention({ ...student, hostId: null })).toBe(false);
    expect(showStudentAttention({ ...student, hostId: "" })).toBe(false);
    expect(showStudentAttention({ ...student, hostId: undefined })).toBe(false);
  });
});
