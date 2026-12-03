/** Mã lỗi 409 của sổ điểm theo cột: backend gửi message tiếng Anh, web phải hiện câu tiếng Việt. */
import { describe, expect, it } from "vitest";
import { ApiError } from "./errors";
import { getErrorMessage } from "./error-messages";

describe("getErrorMessage — sổ điểm theo cột", () => {
  it.each([
    ["GRADE_ALREADY_IN_COLUMN", "đã có điểm ở cột này", "student already has a grade in this column; update it instead"],
    ["GRADES_FINALIZED", "đã chốt", "grades of this class are finalized and can no longer be changed"],
    ["NO_GRADES_TO_FINALIZE", "chưa thể chốt", "no student in this class has a grade to finalize"],
    ["GRADE_COLUMN_HAS_GRADES", "đã có điểm", "column has grades; delete or move them before deleting the column"],
  ])("409 %s", (code, expected, english) => {
    const message = getErrorMessage(new ApiError(409, code, english));
    expect(message).toContain(expected);
    expect(message).not.toContain(english);
  });
});
