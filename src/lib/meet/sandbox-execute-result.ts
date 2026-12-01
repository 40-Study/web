/**
 * Kết quả `POST /submissions/execute` (sandbox trong phòng live) thành nội dung khung Output.
 *
 * Trước đây chỉ xét `error`/`stderr`: chương trình bị dừng vì quá thời gian (stderr rỗng, `exit_code` 0) hiện
 * "SUCCESS" với output trống. Backend giờ trả `verdict` (ACCEPTED, TIME_LIMIT, MEMORY_LIMIT, COMPILATION_ERROR,
 * RUNTIME_ERROR) và `status_id` của Judge0 (3 chạy bình thường); hai trường này quyết định thành công hay lỗi.
 */
import { CODE_VERDICT_LABELS } from "@/components/code-workspace/code-judge-result";

export interface ExecuteResponse {
  stdout?: string;
  stderr?: string;
  error?: string;
  time?: string;
  exit_code?: number;
  status_id?: number;
  verdict?: string;
}

/** Judge0 status khi thiếu `verdict` (dữ liệu cũ hơn): 3 = chạy bình thường. */
const STATUS_VERDICTS: Record<number, string> = { 5: "TIME_LIMIT", 6: "COMPILATION_ERROR" };

function verdictOf(res: ExecuteResponse): string {
  if (res.verdict) return res.verdict;
  if (typeof res.status_id === "number" && res.status_id !== 3) {
    return STATUS_VERDICTS[res.status_id] ?? (res.status_id >= 7 && res.status_id <= 12 ? "RUNTIME_ERROR" : "");
  }
  return "";
}

export function describeExecuteResult(res: ExecuteResponse): { output: string; isError: boolean } {
  const verdict = verdictOf(res);
  const failedVerdict = verdict !== "" && verdict !== "ACCEPTED";
  const errorText = res.error || (res.stderr?.trim() ? res.stderr : "");
  if (!failedVerdict && !errorText) {
    const timeInfo = res.time ? `\n\n[Finished in ${res.time}s]` : "";
    return { output: (res.stdout || "(no output)") + timeInfo, isError: false };
  }
  const parts: string[] = [];
  if (failedVerdict) parts.push(`Kết quả: ${CODE_VERDICT_LABELS[verdict] ?? verdict}`);
  if (errorText) parts.push(errorText.trimEnd());
  // Output in ra trước khi bị dừng vẫn giúp tìm lỗi (vd. vòng lặp vô hạn in liên tục).
  if (res.stdout?.trim()) parts.push(`Output trước khi dừng:\n${res.stdout.trimEnd()}`);
  return { output: parts.join("\n\n"), isError: true };
}
