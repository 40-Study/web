import { describe, expect, it } from "vitest";
import { codeAfterLanguageChange } from "./code-starter-swap";

const PY = 'def main():\n    print("hi")\n';
const CPP = "#include <iostream>\nint main() {}\n";

describe("codeAfterLanguageChange", () => {
  it("mã mẫu chưa sửa của ngôn ngữ cũ được thay bằng mã mẫu ngôn ngữ mới", () => {
    expect(codeAfterLanguageChange(PY, PY, CPP)).toBe(CPP);
  });

  it("mã trống cũng nhận mã mẫu mới", () => {
    expect(codeAfterLanguageChange("  \n", PY, CPP)).toBe(CPP);
  });

  it("khác biệt chỉ ở xuống dòng/khoảng trắng cuối vẫn coi là chưa sửa", () => {
    expect(codeAfterLanguageChange(PY.replace(/\n/g, "\r\n") + "\n\n", PY, CPP)).toBe(CPP);
  });

  it("mã người dùng đã sửa không bao giờ bị thay", () => {
    const edited = PY + "print(42)\n";
    expect(codeAfterLanguageChange(edited, PY, CPP)).toBe(edited);
  });
});
