import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const generateQuiz = vi.hoisted(() => vi.fn());
const createQuestion = vi.hoisted(() => vi.fn());
const getQuestions = vi.hoisted(() => vi.fn());

vi.mock("@/services/ai.service", async (orig) => ({
  ...(await orig<typeof import("@/services/ai.service")>()),
  aiService: { generateQuiz },
}));
vi.mock("@/services/quiz.service", () => ({ quizService: { createQuestion, getQuestions } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AiUnavailableError } from "@/services/ai.service";
import { AiQuizGenerator } from "./ai-quiz-generator";

function renderGenerator() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <AiQuizGenerator quizId="q1" />
    </QueryClientProvider>
  );
  return qc;
}

async function openAndGenerate() {
  fireEvent.click(screen.getByRole("button", { name: /AI tạo câu hỏi/ }));
  fireEvent.change(screen.getByLabelText("Nội dung để AI tạo câu hỏi"), { target: { value: "Vòng lặp trong Python" } });
  fireEvent.change(screen.getByLabelText("Số câu hỏi"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("combobox", { name: "Độ khó" }));
  fireEvent.click(await screen.findByRole("option", { name: "Khó" }));
  fireEvent.click(screen.getByRole("button", { name: "Tạo câu hỏi" }));
}

beforeEach(() => {
  generateQuiz.mockReset();
  createQuestion.mockReset().mockResolvedValue({});
  // Quiz đã có 2 câu: câu thêm mới nối tiếp display_order 3, 4.
  getQuestions.mockReset().mockResolvedValue([{ id: "x1" }, { id: "x2" }]);
});

describe("AiQuizGenerator", () => {
  it("gửi đúng body, xem trước, chỉ thêm câu được chọn, display_order nối tiếp câu có sẵn", async () => {
    generateQuiz.mockResolvedValue([
      { type: "multiple_choice", question: "range(3) cho mấy số?", choices: ["2", "3", "4"], correct_answer: "3", explanation: "" },
      { type: "true_false", question: "Python có for", choices: [], correct_answer: "Đúng", explanation: "" },
      { type: "multiple_choice", question: "Câu lỗi", choices: ["a", "b"], correct_answer: "z", explanation: "" },
    ]);
    const qc = renderGenerator();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    await waitFor(() => expect(getQuestions).toHaveBeenCalled());
    await openAndGenerate();
    await screen.findByText("range(3) cho mấy số?");
    expect(generateQuiz.mock.calls[0][0]).toEqual({ content: "Vòng lặp trong Python", num_questions: 3, difficulty: "hard", language: "vi" });

    // Câu không xác định được đáp án đúng: không chọn được.
    expect((screen.getByRole("checkbox", { name: "Chọn câu AI 3" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Không xác định được đáp án đúng/)).toBeTruthy();
    // Bỏ chọn câu 2 -> chỉ thêm câu 1.
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn câu AI 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Thêm 1 câu đã chọn vào quiz" }));

    await waitFor(() => expect(createQuestion).toHaveBeenCalledTimes(1));
    expect(createQuestion.mock.calls[0]).toEqual([
      "q1",
      expect.objectContaining({ question_text: "range(3) cho mấy số?", question_type: "single_choice", display_order: 3, points: 1 }),
    ]);
    await waitFor(() => expect(screen.queryByText("range(3) cho mấy số?")).toBeNull());
    expect(invalidate).toHaveBeenCalled();
  });

  it("AI 503: báo tạm không khả dụng, có nút thử lại, không thêm gì", async () => {
    generateQuiz.mockRejectedValueOnce(new AiUnavailableError());
    renderGenerator();
    await openAndGenerate();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Trợ lý AI tạm không khả dụng/);
    generateQuiz.mockResolvedValueOnce([{ type: "fill_blank", question: "2+2=?", choices: [], correct_answer: "4", explanation: "" }]);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByText("2+2=?");
    expect(createQuestion).not.toHaveBeenCalled();
  });
});
