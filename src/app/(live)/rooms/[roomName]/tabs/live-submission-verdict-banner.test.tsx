import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LiveSubmissionVerdictBanner from "./live-submission-verdict-banner";

const COMPILER = "main.cpp:2:52: error: expected ';' before '}' token";
const base = { verdict: "compilation_error", test_cases_passed: 0, total_test_cases: 4 };

describe("LiveSubmissionVerdictBanner: lỗi biên dịch của bài nộp", () => {
  it("hiện thông báo của trình biên dịch khi backend trả `compile_output`", () => {
    render(<LiveSubmissionVerdictBanner submission={{ ...base, compile_output: COMPILER }} timedOut={false} />);
    expect(screen.getByTestId("live-submission-verdict").textContent).toContain("Lỗi biên dịch · 0/4 test đạt");
    expect(screen.getByTestId("live-submission-error-detail").textContent).toBe(COMPILER);
  });

  it("đọc trường `error` khi không có `compile_output` (stderr lỗi khi chạy)", () => {
    render(
      <LiveSubmissionVerdictBanner
        submission={{ ...base, verdict: "runtime_error", error: "ZeroDivisionError: division by zero" }}
        timedOut={false}
      />
    );
    expect(screen.getByTestId("live-submission-error-detail").textContent).toContain("ZeroDivisionError");
  });

  it("backend cũ không trả trường nào: chỉ có dòng tóm tắt như trước", () => {
    render(<LiveSubmissionVerdictBanner submission={base} timedOut={false} />);
    expect(screen.getByTestId("live-submission-verdict").textContent).toBe("Kết quả: Lỗi biên dịch · 0/4 test đạt");
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
  });

  it("bài đạt, đang chấm hoặc chấm thủ công không hiện khối lỗi", () => {
    const { rerender } = render(
      <LiveSubmissionVerdictBanner submission={{ ...base, verdict: "accepted", error: "warn" }} timedOut={false} />
    );
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
    rerender(<LiveSubmissionVerdictBanner submission={{ ...base, verdict: "pending", error: "x" }} timedOut={false} />);
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
    rerender(
      <LiveSubmissionVerdictBanner submission={{ ...base, compile_output: COMPILER }} timedOut={false} manualGrading />
    );
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
  });
});
