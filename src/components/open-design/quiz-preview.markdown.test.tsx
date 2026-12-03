/**
 * Câu hỏi và lời giải thích do AI soạn dùng Markdown (khối code có rào ```, `mã`, **in đậm**). Bản xem trước phải hiện
 * đã định dạng, không in nguyên ký hiệu Markdown.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuizPreview } from "./quiz-preview";
import { stepDetail } from "./thinking-timeline";

const question = {
  question: "Đoạn mã sau in ra gì?\n\n```python\nfor i in range(3):\n    print(i)\n```",
  options: ["0 1 2", "1 2 3", "0 1 2 3", "Lỗi cú pháp"],
  correct_answer: 0,
  explanation: "`range(3)` sinh **0, 1, 2**.",
  difficulty: "easy" as const,
  topic: "",
};

describe("QuizPreview: Markdown trong câu hỏi và giải thích", () => {
  it("khối code trong câu hỏi hiện thành khối mã, không còn dấu ```", () => {
    render(<QuizPreview title="Vòng lặp" questions={[question]} />);
    expect(screen.getByText("Đoạn mã sau in ra gì?")).toBeTruthy();
    const code = document.querySelector("pre code");
    expect(code?.textContent).toContain("for i in range(3):");
    expect(document.querySelector("[data-part=question]")?.textContent).not.toContain("```");
  });

  it("giải thích hiện mã và chữ đậm đã định dạng", () => {
    render(<QuizPreview title="Vòng lặp" questions={[question]} />);
    fireEvent.click(screen.getByRole("button", { name: /Đáp án/ }));
    const explain = document.querySelector("[data-part=explanation]");
    expect(explain?.textContent).not.toMatch(/`|\*\*/);
    expect(explain?.querySelector("code")?.textContent).toBe("range(3)");
    expect(explain?.querySelector("strong:not(:first-child), p strong")?.textContent).toBe("0, 1, 2");
  });
});

describe("dòng thời gian: chi tiết của bước", () => {
  it("mã nội bộ của engine không hiện, câu đọc được giữ nguyên", () => {
    for (const token of ["max_correction_turns", "max_wall_clock_seconds", "summarize,trim"])
      expect(stepDetail({ detail: token })).toBe("");
    expect(stepDetail({ detail: "Đọc 2/3 bài giảng" })).toBe("Đọc 2/3 bài giảng");
    expect(stepDetail({ detail: undefined })).toBe("");
  });
});
