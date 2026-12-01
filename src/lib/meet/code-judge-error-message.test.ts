import { describe, expect, it } from "vitest";
import { MeetApiError } from "./api";
import {
  codeJudgeErrorMessage,
  JUDGE_UNAVAILABLE_MESSAGE,
  LANGUAGE_UNSUPPORTED_MESSAGE,
} from "./code-judge-error-message";

const FALLBACK = "Lỗi khi nộp bài";

describe("codeJudgeErrorMessage", () => {
  it("lỗi 4xx dạng {message, code}: hiện câu tiếng Việt của máy chủ, không phải 'HTTP 400'", () => {
    const err = new MeetApiError(400, "HTTP 400", "Đã quá hạn nộp bài.", "SUBMISSION_DEADLINE_PASSED");
    expect(codeJudgeErrorMessage(err, FALLBACK)).toBe("Đã quá hạn nộp bài.");
  });

  it("lỗi 4xx dạng {error}: câu tiếng Việt trong `error` cũng được giữ", () => {
    const err = new MeetApiError(413, "Mã nguồn quá dài (tối đa 64 KB).");
    expect(codeJudgeErrorMessage(err, FALLBACK)).toBe("Mã nguồn quá dài (tối đa 64 KB).");
  });

  it("429 không có câu tiếng Việt: câu giới hạn tần suất chung", () => {
    expect(codeJudgeErrorMessage(new MeetApiError(429, "HTTP 429"), FALLBACK)).toMatch(/quá nhiều lần/);
  });

  it("4xx tiếng Anh không có trong bảng dịch: không in tiếng Anh, dùng câu của nơi gọi", () => {
    const err = new MeetApiError(400, "assignment closed for weird reason");
    expect(codeJudgeErrorMessage(err, FALLBACK)).toBe(FALLBACK);
  });

  it("giữ cách xử lý cũ cho máy chấm hỏng và ngôn ngữ chưa hỗ trợ", () => {
    expect(codeJudgeErrorMessage(new MeetApiError(503, "HTTP 503"), FALLBACK)).toBe(JUDGE_UNAVAILABLE_MESSAGE);
    expect(
      codeJudgeErrorMessage(new MeetApiError(400, "HTTP 400", "x", "ERR_LANGUAGE_UNSUPPORTED"), FALLBACK)
    ).toBe(LANGUAGE_UNSUPPORTED_MESSAGE);
  });
});
