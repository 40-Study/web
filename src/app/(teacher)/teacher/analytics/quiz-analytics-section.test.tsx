/**
 * G9: thống kê bài kiểm tra. KPI theo dto.QuizStatisticsDTO (GET /quizzes/:id/statistics có sẵn); bảng theo câu theo
 * contract C1 (GET /quizzes/:id/question-stats) — route chưa có (501) phải hiện "chưa có dữ liệu", không báo lỗi.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { QuizAnalyticsSection, sortByWrongRate } from "./quiz-analytics-section";
import { ApiError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import type { QuizQuestionStat } from "@/services/analytics.service";

const STATS = {
  quiz_id: "q1",
  title: "Kiểm tra Git",
  total_attempts: 8,
  average_score: 72.5,
  highest_score: 100,
  lowest_score: 40,
  pass_rate: 62.5,
  average_time_seconds: 305,
};

const q = (id: string, wrong: number, extra: Partial<QuizQuestionStat> = {}): QuizQuestionStat => ({
  question_id: id,
  content: `Câu ${id}`,
  attempts: 8,
  wrong_rate: wrong,
  first_try_correct_rate: 1 - wrong,
  avg_think_seconds: 42,
  ...extra,
});

function mockBackend(questionStats: () => unknown) {
  mockApi.get.mockImplementation((url: string) => {
    if (url === "/me/quizzes") return Promise.resolve(envelope({ data: [{ id: "q1", title: "Kiểm tra Git", question_count: 3 }], total: 1 }));
    if (url === "/quizzes/q1/statistics") return Promise.resolve(envelope(STATS));
    if (url === "/quizzes/q1/question-stats") {
      try {
        return Promise.resolve(envelope(questionStats()));
      } catch (e) {
        return Promise.reject(e);
      }
    }
    return Promise.reject(new Error(`unmocked ${url}`));
  });
}

async function pickQuiz() {
  // Trigger bị disabled tới khi danh sách tải xong; Radix chỉ dựng các mục khi mở nên phải chờ trigger bật rồi mới bấm.
  const trigger = (await screen.findByRole("combobox", { name: /Chọn bài kiểm tra/ })) as HTMLButtonElement;
  await waitFor(() => expect(trigger.disabled).toBe(false));
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("option", { name: /Kiểm tra Git \(3 câu\)/ }));
}

beforeEach(() => resetMockApi());

describe("QuizAnalyticsSection", () => {
  it("sắp câu sai nhiều nhất lên đầu, cùng tỷ lệ thì câu nhiều lượt trước", () => {
    const sorted = sortByWrongRate([q("a", 0.2), q("b", 0.7), q("c", 0.7, { attempts: 20 })]);
    expect(sorted.map((x) => x.question_id)).toEqual(["c", "b", "a"]);
  });

  it("chọn quiz: KPI theo tên trường backend + bảng theo câu (tỷ lệ 0..1 → %; null thời gian = chưa có)", async () => {
    mockBackend(() => ({ items: [q("1", 0.25), q("2", 0.75, { avg_think_seconds: null })] }));
    renderWithProviders(<QuizAnalyticsSection />);
    await pickQuiz();

    expect(await screen.findByText("62,5%")).toBeTruthy();
    expect(screen.getByText("72,5")).toBeTruthy();
    expect(screen.getByText("100 / 40")).toBeTruthy();
    expect(screen.getByText("5 phút 5 giây")).toBeTruthy();

    const table = await screen.findByTestId("question-stats");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]).getByText("Câu 2")).toBeTruthy();
    expect(within(rows[0]).getByText("75%")).toBeTruthy();
    expect(within(rows[0]).getByText("Chưa có dữ liệu")).toBeTruthy();
    expect(within(rows[1]).getByText("42 giây")).toBeTruthy();
  });

  it("question-stats chưa triển khai (501) thì hiện câu chưa có dữ liệu, KPI vẫn hiện", async () => {
    mockBackend(() => {
      throw new ApiError(501, "NOT_IMPLEMENTED", "x");
    });
    renderWithProviders(<QuizAnalyticsSection />);
    await pickQuiz();
    expect(await screen.findByText("Chưa có dữ liệu theo từng câu hỏi cho bài kiểm tra này.")).toBeTruthy();
    expect(screen.getByText("62,5%")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
