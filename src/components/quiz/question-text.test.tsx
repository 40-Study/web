import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QuestionText, hasCodeFence } from "./question-text";

describe("question-text", () => {
  it("nhận ra câu hỏi có khối mã", () => {
    expect(hasCodeFence("Kết quả?\n```python\nprint(1)\n```")).toBe(true);
    expect(hasCodeFence("Hàm `len()` trả về gì?")).toBe(false);
  });

  it("hiển thị khối mã giữ nguyên thụt dòng thay vì chữ ``` thô", () => {
    const { container } = render(
      <QuestionText text={"Đoạn mã in ra gì?\n\n```python\nif x:\n    print(x)\n```"} />
    );
    expect(screen.getByText("Đoạn mã in ra gì?")).toBeTruthy();
    const code = container.querySelector("pre");
    expect(code?.textContent).toContain("    print(x)");
    expect(container.textContent).not.toContain("```");
  });

  it("phần chữ quanh khối mã đi qua renderProse của màn hình và giữ xuống dòng", () => {
    const { container } = render(
      <QuestionText
        text={"Dòng 1\nDòng 2\n```js\nlet a = 1;\n```\nĐáp án nào đúng?"}
        renderProse={(prose) => <b data-testid="prose">{prose}</b>}
      />
    );
    const proses = screen.getAllByTestId("prose");
    expect(proses.map((p) => p.textContent)).toEqual(["Dòng 1\nDòng 2", "Đáp án nào đúng?"]);
    expect(proses[0].parentElement?.className).toContain("whitespace-pre-line");
    expect(container.querySelector("pre")?.textContent).toContain("let a = 1;");
  });

  it("câu không có khối mã đi thẳng qua renderProse, không thêm khung bao", () => {
    const { container } = render(
      <QuestionText text="Hàm `len()` trả về gì?" renderProse={(p) => <span>{p}</span>} />
    );
    expect(container.firstElementChild?.tagName).toBe("SPAN");
  });

  it("không có renderProse thì hiện chữ thường", () => {
    render(<QuestionText text="2 + 2 = ?" />);
    expect(screen.getByText("2 + 2 = ?")).toBeTruthy();
  });

  it("thiếu nội dung câu hỏi thì không lỗi", () => {
    const { container } = render(<QuestionText text={undefined} />);
    expect(container.textContent).toBe("");
  });
});
