/**
 * G9: thống kê quiz (GET /quizzes/:id/statistics có sẵn, dto.QuizStatisticsDTO), số liệu theo câu và heatmap tua lại
 * (contract C1, backend đang làm). Route chưa có (404/501/503) là "chưa khả dụng", không retry.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import {
  analyticsService,
  isFeatureUnavailableError,
  retryUnlessFeatureUnavailable,
} from "@/services/analytics.service";
import { ApiError, NotFoundError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";

beforeEach(() => resetMockApi());

describe("analyticsService — quiz và video", () => {
  it("GET /me/quizzes bóc data.data của QuizListDTO", async () => {
    mockApi.get.mockResolvedValue(envelope({ data: [{ id: "q1", title: "Git", question_count: 5 }], total: 1 }));
    expect(await analyticsService.getMyQuizzes()).toEqual([{ id: "q1", title: "Git", question_count: 5 }]);
    expect(mockApi.get).toHaveBeenCalledWith("/me/quizzes", { params: { page: 1, page_size: 100 } });
  });

  it("statistics và question-stats theo id quiz", async () => {
    mockApi.get.mockResolvedValue(envelope({ quiz_id: "q1", pass_rate: 50 }));
    expect((await analyticsService.getQuizStatistics("q1")).pass_rate).toBe(50);
    expect(mockApi.get).toHaveBeenLastCalledWith("/quizzes/q1/statistics");

    const item = { question_id: "x", content: "2+2?", attempts: 4, wrong_rate: 0.5, first_try_correct_rate: 0.25, avg_think_seconds: null };
    mockApi.get.mockResolvedValue(envelope({ items: [item] }));
    expect(await analyticsService.getQuizQuestionStats("q1")).toEqual([item]);
    expect(mockApi.get).toHaveBeenLastCalledWith("/quizzes/q1/question-stats");
  });

  it("rewind-heatmap gửi lesson_id qua query", async () => {
    mockApi.get.mockResolvedValue(envelope({ lesson_id: "l1", duration_seconds: 600, buckets: [] }));
    await analyticsService.getRewindHeatmap("co1", "l1");
    expect(mockApi.get).toHaveBeenCalledWith("/teacher/courses/co1/rewind-heatmap", { params: { lesson_id: "l1" } });
  });

  it("404/501/503 là chưa khả dụng và không retry; 500 vẫn retry", () => {
    expect(isFeatureUnavailableError(new NotFoundError("x"))).toBe(true);
    expect(isFeatureUnavailableError(new ApiError(501, "NOT_IMPLEMENTED", "x"))).toBe(true);
    expect(isFeatureUnavailableError(new ApiError(503, "ai_unavailable", "x"))).toBe(true);
    expect(isFeatureUnavailableError(new ApiError(500, "ERR_INTERNAL", "x"))).toBe(false);
    expect(isFeatureUnavailableError(new Error("network"))).toBe(false);
    expect(retryUnlessFeatureUnavailable(0, new NotFoundError("x"))).toBe(false);
    expect(retryUnlessFeatureUnavailable(0, new ApiError(500, "ERR_INTERNAL", "x"))).toBe(true);
    expect(retryUnlessFeatureUnavailable(3, new ApiError(500, "ERR_INTERNAL", "x"))).toBe(false);
  });
});
