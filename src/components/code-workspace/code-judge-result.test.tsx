import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CodeJudgeResult } from "./code-judge-result";
import type { ContestCodeResult } from "@/types/contest";
const result: ContestCodeResult = {
  id: "submission",
  problem_id: "problem",
  language: "python",
  status: "WRONG_ANSWER",
  score: 50,
  max_score: 100,
  passed: 1,
  total: 2,
  execution_time_ms: 12,
  memory_used_kb: 1024,
  created_at: "2026-10-15T12:00:00Z",
  tests: [
    { number: 1, hidden: false, status: "ACCEPTED", output: "5", expected: "5" },
    {
      number: 2,
      hidden: true,
      status: "WRONG_ANSWER",
      output: "secret-output",
      expected: "secret-answer",
      error: "secret-error",
    },
  ],
};
describe("Judge result details", () => {
  it("lets learners inspect a test without revealing hidden answers or errors", async () => {
    render(<CodeJudgeResult result={result} />);
    expect(screen.getByRole("status").textContent).toContain("Sai kết quả");
    expect(screen.getByRole("status").textContent).toContain("50/100 điểm");
    await userEvent.click(screen.getByRole("button", { name: "Test 2" }));
    expect(screen.getByText("Test ẩn. Đầu vào và đáp án được giữ kín.")).toBeTruthy();
    expect(screen.queryByText(/secret-/)).not.toBeTruthy();
    expect(screen.getByRole("button", { name: "Test 2" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    await userEvent.click(screen.getByRole("button", { name: "Test 1" }));
    expect(screen.getByText("KẾT QUẢ MONG ĐỢI")).toBeTruthy();
  });
  it("labels a trial run separately from a scored submission", () => {
    render(<CodeJudgeResult result={{ ...result, id: undefined }} />);
    expect(screen.getByRole("status").textContent).toContain("Chạy thử, không tính điểm");
    expect(screen.getByRole("status").textContent).not.toContain("50/100 điểm");
  });
  it("a trial run that finished without errors is not called accepted, and an empty output is pointed out", () => {
    render(
      <CodeJudgeResult
        result={{
          ...result,
          id: undefined,
          status: "ACCEPTED",
          passed: 1,
          total: 1,
          tests: [{ number: 1, hidden: false, status: "ACCEPTED", output: "" }],
        }}
      />
    );
    const banner = screen.getByRole("status");
    expect(banner.textContent).toContain("Chạy xong");
    expect(banner.textContent).not.toContain("Chấp nhận");
    expect(banner.textContent).toContain("Chương trình không in ra gì.");
    expect(banner.getAttribute("data-passed")).toBe("neutral");
    expect(screen.getByText("Test 1 · Chạy xong")).toBeTruthy();
  });
  it("a trial run with output does not show the empty-output note", () => {
    render(
      <CodeJudgeResult
        result={{
          ...result,
          id: undefined,
          status: "ACCEPTED",
          tests: [{ number: 1, hidden: false, status: "ACCEPTED", output: "3" }],
        }}
      />
    );
    expect(screen.getByRole("status").textContent).not.toContain("không in ra gì");
  });
  it("a failed trial run keeps its real verdict", () => {
    render(
      <CodeJudgeResult
        result={{
          ...result,
          id: undefined,
          status: "RUNTIME_ERROR",
          tests: [{ number: 1, hidden: false, status: "RUNTIME_ERROR", output: "", error: "boom" }],
        }}
      />
    );
    expect(screen.getByRole("status").textContent).toContain("Lỗi khi chạy");
    expect(screen.getByRole("status").getAttribute("data-passed")).toBe("false");
  });
  it("a scored submission that passed is still accepted", () => {
    render(<CodeJudgeResult result={{ ...result, status: "ACCEPTED", passed: 2, score: 100 }} />);
    expect(screen.getByRole("status").textContent).toContain("Chấp nhận");
    expect(screen.getByRole("status").getAttribute("data-passed")).toBe("true");
  });
  it("bài học có ngưỡng đạt: nói rõ bài nộp đạt hay chưa đạt yêu cầu", () => {
    const { rerender } = render(<CodeJudgeResult result={{ ...result, is_passed: true, pass_percentage: 50 }} />);
    expect(screen.getByTestId("judge-pass-threshold").textContent).toBe("Đạt yêu cầu của bài (cần 50/100 điểm)");
    rerender(<CodeJudgeResult result={{ ...result, is_passed: false, pass_percentage: 80 }} />);
    expect(screen.getByTestId("judge-pass-threshold").textContent).toBe("Chưa đạt yêu cầu của bài (cần 80/100 điểm)");
  });
  it("cuộc thi và lượt chạy thử không có dòng ngưỡng đạt", () => {
    const { rerender } = render(<CodeJudgeResult result={result} />);
    expect(screen.queryByTestId("judge-pass-threshold")).toBeNull();
    rerender(<CodeJudgeResult result={{ ...result, id: undefined, is_passed: true }} />);
    expect(screen.queryByTestId("judge-pass-threshold")).toBeNull();
  });
  it("test công khai hiện đầu vào và thời gian chạy; hideSummary bỏ dòng tóm tắt", async () => {
    render(
      <CodeJudgeResult
        hideSummary
        result={{
          ...result,
          tests: [{ number: 1, hidden: false, status: "ACCEPTED", input: "2 3", output: "5", expected: "5", execution_time_ms: 7 }],
        }}
      />
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Test 1 · Chấp nhận · 7 ms")).toBeTruthy();
    expect(screen.getByText("ĐẦU VÀO")).toBeTruthy();
    expect(screen.getByText("2 3")).toBeTruthy();
  });
});
