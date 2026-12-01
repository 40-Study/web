import { describe, expect, it } from "vitest";
import { MeetApiError } from "./api";
import { SESSION_EXPIRED_MESSAGE } from "@/lib/error-messages";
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
  it("401: phiên đăng nhập hết hạn", () => {
    expect(codeJudgeErrorMessage(new MeetApiError(401, "unauthorized"), FALLBACK)).toBe(SESSION_EXPIRED_MESSAGE);
  });

  it("403 của phòng live: câu riêng cho bị mời ra và không còn trong buổi, còn lại là không có quyền", () => {
    expect(codeJudgeErrorMessage(new MeetApiError(403, "forbidden", "KICKED"), FALLBACK)).toMatch(/bị mời ra khỏi buổi học/);
    expect(codeJudgeErrorMessage(new MeetApiError(403, "forbidden", "NOT_SESSION_MEMBER"), FALLBACK)).toMatch(
      /không còn trong buổi học/
    );
    expect(codeJudgeErrorMessage(new MeetApiError(403, "HTTP 403"), FALLBACK)).toBe("Bạn không có quyền làm bài tập này.");
  });

  it("429 có retry_after: nói rõ phải chờ bao lâu", () => {
    const err = new MeetApiError(429, "Too many requests, please try again later", undefined, undefined, 42);
    expect(codeJudgeErrorMessage(err, FALLBACK)).toBe("Bạn chạy/nộp bài quá nhiều lần, vui lòng thử lại sau 42 giây.");
  });

  it("mã chấm bài mới: câu tiếng Việt của máy chủ được giữ nguyên (kể cả số ngày nộp muộn)", () => {
    const msg = "Đã hết thời gian nộp muộn (tối đa 3 ngày sau hạn nộp).";
    expect(codeJudgeErrorMessage(new MeetApiError(409, "HTTP 409", msg, "ASSIGNMENT_LATE_WINDOW_CLOSED"), FALLBACK)).toBe(msg);
    expect(codeJudgeErrorMessage(new MeetApiError(409, "HTTP 409", "judge busy", "JUDGE_BUSY"), FALLBACK)).toMatch(
      /đang được chấm/
    );
  });
  it("ASSIGNMENT_NO_TEST_CASES lúc nộp: câu cho học viên khi máy chủ không gửi câu tiếng Việt", () => {
    const err = new MeetApiError(409, "HTTP 409", "assignment has no test cases", "ASSIGNMENT_NO_TEST_CASES");
    expect(codeJudgeErrorMessage(err, FALLBACK)).toBe("Bài tập này chưa có test để chấm. Hãy báo giáo viên.");
    const vn = new MeetApiError(409, "HTTP 409", "Bài tập chưa có test case nên chưa nộp được.", "ASSIGNMENT_NO_TEST_CASES");
    expect(codeJudgeErrorMessage(vn, FALLBACK)).toBe("Bài tập chưa có test case nên chưa nộp được.");
  });
});
