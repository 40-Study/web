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

  it("chỉ hiện `compile_output` khi lỗi biên dịch: lỗi khi chạy đã có trong bảng từng test", () => {
    render(
      <LiveSubmissionVerdictBanner
        submission={{ ...base, verdict: "runtime_error", compile_output: "ZeroDivisionError: division by zero" }}
        timedOut={false}
      />
    );
    expect(screen.getByTestId("live-submission-verdict").textContent).toContain("Lỗi khi chạy");
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
  });

  it("backend cũ không trả trường nào: chỉ có dòng tóm tắt như trước", () => {
    render(<LiveSubmissionVerdictBanner submission={base} timedOut={false} />);
    expect(screen.getByTestId("live-submission-verdict").textContent).toBe("Kết quả: Lỗi biên dịch · 0/4 test đạt");
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
  });

  it("bài đạt, đang chấm hoặc chấm thủ công không hiện khối lỗi", () => {
    const { rerender } = render(
      <LiveSubmissionVerdictBanner submission={{ ...base, verdict: "accepted", compile_output: "warn" }} timedOut={false} />
    );
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
    rerender(<LiveSubmissionVerdictBanner submission={{ ...base, verdict: "pending", compile_output: "x" }} timedOut={false} />);
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
    rerender(
      <LiveSubmissionVerdictBanner submission={{ ...base, compile_output: COMPILER }} timedOut={false} manualGrading />
    );
    expect(screen.queryByTestId("live-submission-error-detail")).toBeNull();
  });
});

describe("LiveSubmissionVerdictBanner: nộp muộn", () => {
  it("bài nộp muộn có phạt: nói rõ đã trừ bao nhiêu phần trăm", () => {
    render(
      <LiveSubmissionVerdictBanner
        submission={{ verdict: "accepted", test_cases_passed: 3, total_test_cases: 3, is_late: true, late_penalty_percent: 20 }}
        timedOut={false}
      />
    );
    expect(screen.getByTestId("live-submission-late").textContent).toBe("Nộp muộn, đã trừ 20% điểm.");
  });

  it("nộp muộn không phạt và nộp đúng hạn", () => {
    const { rerender } = render(
      <LiveSubmissionVerdictBanner submission={{ verdict: "accepted", is_late: true, late_penalty_percent: 0 }} timedOut={false} />
    );
    expect(screen.getByTestId("live-submission-late").textContent).toBe("Nộp muộn.");
    rerender(<LiveSubmissionVerdictBanner submission={{ verdict: "accepted", is_late: false }} timedOut={false} />);
    expect(screen.queryByTestId("live-submission-late")).toBeNull();
  });
});
