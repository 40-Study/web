import { describe, expect, it } from "vitest";
import { formatScoreInput, formatScoreOutOf, formatScoreVi } from "./format-score-vi";

describe("formatScoreVi / formatScoreOutOf", () => {
  it("dùng dấu phẩy thập phân kiểu Việt và bỏ số 0 thừa", () => {
    expect(formatScoreVi(8.5)).toBe("8,5");
    expect(formatScoreVi(10)).toBe("10");
    expect(formatScoreVi(7.25)).toBe("7,25");
    expect(formatScoreVi(8.0)).toBe("8");
    expect(formatScoreVi(1000)).toBe("1000");
  });

  it("ghép điểm với thang", () => {
    expect(formatScoreOutOf(8.5, 10)).toBe("8,5/10");
    expect(formatScoreOutOf(85, 100)).toBe("85/100");
  });

  it("không có thang thì chỉ in điểm", () => {
    expect(formatScoreOutOf(8.5, null)).toBe("8,5");
    expect(formatScoreOutOf(8.5, 0)).toBe("8,5");
  });
  it("ô sửa điểm giữ tới 6 chữ số thập phân để lưu lại không bị làm tròn", () => {
    expect(formatScoreInput(8.333)).toBe("8,333");
    expect(formatScoreInput(8.123456)).toBe("8,123456");
    expect(formatScoreInput(8.5)).toBe("8,5");
    expect(formatScoreInput(1000)).toBe("1000");
  });
});
