import { describe, expect, it } from "vitest";
import { describeExecuteResult } from "./sandbox-execute-result";

describe("describeExecuteResult", () => {
  it("quá thời gian (stderr rỗng, exit_code 0) là lỗi, không phải thành công", () => {
    const r = describeExecuteResult({ stdout: "", stderr: "", exit_code: 0, status_id: 5, verdict: "TIME_LIMIT" });
    expect(r.isError).toBe(true);
    expect(r.output).toContain("Kết quả: Quá thời gian");
  });

  it("thiếu `verdict` thì dựa vào status_id", () => {
    expect(describeExecuteResult({ stdout: "", status_id: 5 }).output).toContain("Quá thời gian");
    expect(describeExecuteResult({ stdout: "", status_id: 11, stderr: "boom" }).output).toContain("Lỗi khi chạy");
  });

  it("lỗi biên dịch: verdict kèm thông báo của trình biên dịch", () => {
    const r = describeExecuteResult({ status_id: 6, verdict: "COMPILATION_ERROR", error: "main.cpp:1: error: x" });
    expect(r.isError).toBe(true);
    expect(r.output).toBe("Kết quả: Lỗi biên dịch\n\nmain.cpp:1: error: x");
  });

  it("lỗi khi chạy giữ output đã in trước khi dừng", () => {
    const r = describeExecuteResult({ stdout: "1\n2\n", stderr: "Traceback", verdict: "RUNTIME_ERROR", status_id: 11 });
    expect(r.output).toContain("Traceback");
    expect(r.output).toContain("Output trước khi dừng:\n1\n2");
  });

  it("chạy bình thường: output và thời gian như trước", () => {
    const r = describeExecuteResult({ stdout: "3\n", time: "0.01", status_id: 3, verdict: "ACCEPTED", exit_code: 0 });
    expect(r).toEqual({ output: "3\n\n\n[Finished in 0.01s]", isError: false });
  });
});
