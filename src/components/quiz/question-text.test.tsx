import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FencedQuestionText, hasCodeFence } from "./question-text";

describe("question-text", () => {
  it("nhận ra câu hỏi có khối mã", () => {
    expect(hasCodeFence("Kết quả?\n```python\nprint(1)\n```")).toBe(true);
    expect(hasCodeFence("Hàm `len()` trả về gì?")).toBe(false);
  });

  it("hiển thị khối mã giữ nguyên thụt dòng thay vì chữ ``` thô", () => {
    const { container } = render(
      <FencedQuestionText text={"Đoạn mã in ra gì?\n\n```python\nif x:\n    print(x)\n```"} />
    );
    expect(screen.getByText("Đoạn mã in ra gì?")).toBeTruthy();
    const code = container.querySelector("pre");
    expect(code?.textContent).toContain("    print(x)");
    expect(container.textContent).not.toContain("```");
  });
});
