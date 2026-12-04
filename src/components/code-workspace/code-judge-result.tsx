"use client";
import { useState } from "react";
import { CheckCircle2, XCircle, LockKeyhole, Clock3, Terminal } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import type { ContestCodeResult } from "@/types/contest";
import "./workbench.css";

export const CODE_VERDICT_LABELS: Record<string, string> = {
  ACCEPTED: "Chấp nhận",
  WRONG_ANSWER: "Sai kết quả",
  TIME_LIMIT: "Quá thời gian",
  MEMORY_LIMIT: "Quá bộ nhớ",
  COMPILATION_ERROR: "Lỗi biên dịch",
  RUNTIME_ERROR: "Lỗi khi chạy",
};
/** Nhãn của lượt chạy thử không lỗi: chạy thử không so đáp án nên không được gọi là "Chấp nhận". */
export const RUN_FINISHED_LABEL = "Chạy xong";
export const RUN_EMPTY_OUTPUT_NOTE = "Chương trình không in ra gì.";

/**
 * Bài tập trong bài học có ngưỡng đạt riêng (pass_percentage): "Sai kết quả" với 3/4 test vẫn có thể đạt bài.
 * Verdict giữ nguyên kết quả máy chấm; dòng này nói rõ bài nộp có đủ điểm để hoàn thành bài học không.
 */
export function passThresholdText(isPassed: boolean, passPercentage?: number): string {
  const need =
    typeof passPercentage === "number" && passPercentage > 0
      ? ` (cần ${passPercentage}/100 điểm)`
      : "";
  return isPassed ? `Đạt yêu cầu của bài${need}` : `Chưa đạt yêu cầu của bài${need}`;
}

export function CodeJudgeResult({
  result,
  hideSummary = false,
}: {
  result: ContestCodeResult;
  /** Chỉ hiện danh sách test và chi tiết (nơi gọi đã có dòng tóm tắt verdict riêng). */
  hideSummary?: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const test = result.tests[Math.min(selected, result.tests.length - 1)];
  const accepted = result.status === "ACCEPTED";
  // Lượt chạy thử (chưa có id bài nộp) không có đáp án để so: ACCEPTED chỉ nghĩa là chạy hết, không lỗi.
  const isRun = !result.id;
  const ranClean = isRun && accepted;
  const label = (status: string) =>
    isRun && status === "ACCEPTED" ? RUN_FINISHED_LABEL : (CODE_VERDICT_LABELS[status] ?? status);
  const emptyOutput = ranClean && result.tests.every((t) => t.hidden || !t.output?.trim());
  return (
    <div className="judge-result" aria-label="Kết quả Judge0">
      {!hideSummary && (
        <div
          role="status"
          className="judge-result-banner"
          data-passed={ranClean ? "neutral" : accepted}
        >
          {ranClean ? (
            <Terminal className="h-5 w-5 shrink-0" />
          ) : accepted ? (
            <CheckCircle2 className="h-5 w-5 shrink-0" />
          ) : (
            <XCircle className="h-5 w-5 shrink-0" />
          )}
          <div className="flex-1">
            <strong>{label(result.status)}</strong>
            <p className="mt-1 text-[10px] opacity-75">
              {result.passed}/{result.total} test {isRun ? "chạy không lỗi" : "đạt"} ·{" "}
              {isRun
                ? "Chạy thử, không tính điểm và không so với đáp án"
                : `${result.score}/${result.max_score} điểm`}
            </p>
            {emptyOutput && <p className="mt-1 text-[11px] font-medium">{RUN_EMPTY_OUTPUT_NOTE}</p>}
            {!isRun && typeof result.is_passed === "boolean" && (
              <p className="mt-1 text-[11px] font-medium" data-testid="judge-pass-threshold">
                {passThresholdText(result.is_passed, result.pass_percentage)}
              </p>
            )}
          </div>
          <span className="flex items-center gap-1 text-[10px]">
            <Clock3 className="h-3 w-3" />
            {result.execution_time_ms} ms
          </span>
        </div>
      )}
      <div className="judge-test-grid" aria-label="Các test đã chấm">
        {result.tests.map((item, index) => (
          <Toggle
            key={item.number}
            variant="outline"
            size="sm"
            pressed={Math.min(selected, result.tests.length - 1) === index}
            onPressedChange={() => setSelected(index)}
            className="h-auto gap-1.5 px-2.5 py-1.5 text-[10px] font-normal text-muted-foreground data-[state=on]:border-[#129e6b] data-[state=on]:bg-[#effaf4] data-[state=on]:text-[#087a50] dark:data-[state=on]:border-[#34d399] dark:data-[state=on]:bg-[#12392b] dark:data-[state=on]:text-[#6ee7b7]"
          >
            {ranClean ? (
              <Terminal className="h-3 w-3" />
            ) : item.status === "ACCEPTED" ? (
              <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-3 w-3 text-red-500" />
            )}
            Test {item.number}
            {item.hidden && <LockKeyhole className="h-2.5 w-2.5" />}
          </Toggle>
        ))}
      </div>
      {test && (
        <div className="judge-test-detail">
          <p className="text-[11px] font-medium">
            Test {test.number} · {label(test.status)}
            {typeof test.execution_time_ms === "number" && ` · ${test.execution_time_ms} ms`}
          </p>
          {test.hidden ? (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Test ẩn. Đầu vào và đáp án được giữ kín.
            </p>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {test.input !== undefined && (
                <div className="sm:col-span-2">
                  <p className="text-[10px] text-muted-foreground">ĐẦU VÀO</p>
                  <pre>{test.input || "(trống)"}</pre>
                </div>
              )}
              <div>
                <p className="text-[10px] text-muted-foreground">ĐẦU RA CỦA BẠN</p>
                <pre>{test.output || "(trống)"}</pre>
              </div>
              {test.expected !== undefined && (
                <div>
                  <p className="text-[10px] text-muted-foreground">KẾT QUẢ MONG ĐỢI</p>
                  <pre>{test.expected || "(trống)"}</pre>
                </div>
              )}
              {test.error && (
                <pre className="text-red-600 sm:col-span-2 dark:text-red-400">{test.error}</pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
