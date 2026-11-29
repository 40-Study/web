import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { post, get: vi.fn() } }));

import { ApiError } from "@/lib/errors";
import { AiUnavailableError, aiService } from "./ai.service";

beforeEach(() => {
  post.mockReset();
});

describe("aiService.codeHint", () => {
  const input = { lesson_content_id: "c1", language: "python", source_code: "print(1)", hint_level: 2 as const };

  it("200: trả gợi ý + error_category; body đúng contract và chấp nhận 503 qua validateStatus", async () => {
    post.mockResolvedValue({ status: 200, data: { message: "success", data: { hint: "Xem lại vòng lặp", error_category: "wrong_answer", hint_level: 2 } } });
    const out = await aiService.codeHint(input);
    expect(out).toEqual({ available: true, hint: "Xem lại vòng lặp", error_category: "wrong_answer", hint_level: 2 });
    const [url, body, config] = post.mock.calls[0];
    expect(url).toBe("/ai/code-hint");
    expect(body).toEqual(input);
    expect(config.validateStatus(503)).toBe(true);
    expect(config.validateStatus(500)).toBe(false);
    expect(config.timeout).toBeGreaterThan(60_000);
  });

  it("503 AI tắt: vẫn đọc error_category rule-based từ body", async () => {
    post.mockResolvedValue({
      status: 503,
      data: { message: "Trợ lý AI tạm không khả dụng", code: "ai_unavailable", error: "ai_unavailable", error_category: "tle", hint_level: 2 },
    });
    expect(await aiService.codeHint(input)).toEqual({ available: false, hint: null, error_category: "tle", hint_level: 2 });
  });

  it("error_category lạ/null -> null", async () => {
    post.mockResolvedValue({ status: 503, data: { error_category: "weird" } });
    expect((await aiService.codeHint(input)).error_category).toBeNull();
    post.mockResolvedValue({ status: 200, data: { data: { hint: "h", error_category: null, hint_level: 1 } } });
    expect((await aiService.codeHint({ ...input, hint_level: 1 })).error_category).toBeNull();
  });
});

describe("aiService.generateQuiz / chat", () => {
  it("quiz: trả mảng câu, choices null -> []", async () => {
    post.mockResolvedValue({
      data: { data: { questions: [{ type: "fill_blank", question: "2+2=?", choices: null, correct_answer: "4", explanation: "" }] } },
    });
    const out = await aiService.generateQuiz({ content: "x", num_questions: 1, difficulty: "easy", language: "vi" });
    expect(out[0].choices).toEqual([]);
    expect(post.mock.calls[0][0]).toBe("/ai/quiz/generate");
    expect(post.mock.calls[0][2].timeout).toBeGreaterThan(120_000);
  });

  it("503 -> AiUnavailableError; lỗi 4xx giữ nguyên", async () => {
    post.mockRejectedValueOnce(new ApiError(503, "UNKNOWN", "Có lỗi xảy ra"));
    await expect(aiService.generateQuiz({ content: "x", num_questions: 1, difficulty: "easy", language: "vi" })).rejects.toBeInstanceOf(
      AiUnavailableError
    );
    const forbidden = new ApiError(403, "FORBIDDEN", "Không có quyền");
    post.mockRejectedValueOnce(forbidden);
    await expect(aiService.chat({ message: "hi" })).rejects.toBe(forbidden);
  });
});
