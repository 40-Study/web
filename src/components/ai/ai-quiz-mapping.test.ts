import { describe, expect, it } from "vitest";
import { mapAiQuestion } from "./ai-quiz-mapping";

const q = (over: Partial<Parameters<typeof mapAiQuestion>[0]>) => ({
  type: "multiple_choice",
  question: "Thủ đô Việt Nam?",
  choices: ["A. Huế", "B. Hà Nội", "C. Đà Nẵng"],
  correct_answer: "Hà Nội",
  explanation: "Từ 1010",
  ...over,
});

describe("mapAiQuestion", () => {
  it("multiple_choice một đáp án đúng (so chữ, bỏ nhãn A./B.) -> single_choice", () => {
    const out = mapAiQuestion(q({}));
    expect(out.ok && out.dto.question_type).toBe("single_choice");
    expect(out.ok && out.dto.answers.map((a) => a.is_correct)).toEqual([false, true, false]);
    expect(out.ok && out.dto.explanation).toBe("Từ 1010");
    expect(out.ok && out.dto.points).toBe(1);
  });

  it("đáp án dạng nhãn 'C' / 'c)'", () => {
    for (const correct of ["C", "c)", "(c)"]) {
      const out = mapAiQuestion(q({ correct_answer: correct }));
      expect(out.ok && out.dto.answers.findIndex((a) => a.is_correct)).toBe(2);
    }
  });

  it("không khớp đáp án nào / thiếu lựa chọn -> không thêm được", () => {
    expect(mapAiQuestion(q({ correct_answer: "Sài Gòn" })).ok).toBe(false);
    expect(mapAiQuestion(q({ choices: ["Chỉ một"] })).ok).toBe(false);
  });

  it("true_false: Đúng/Sai theo correct_answer (vi/en)", () => {
    const yes = mapAiQuestion(q({ type: "true_false", choices: [], correct_answer: "True" }));
    expect(yes.ok && yes.dto).toMatchObject({
      question_type: "true_false",
      answers: [
        { answer_text: "Đúng", is_correct: true },
        { answer_text: "Sai", is_correct: false },
      ],
    });
    const no = mapAiQuestion(q({ type: "true_false", correct_answer: "Sai" }));
    expect(no.ok && no.dto.answers[1].is_correct).toBe(true);
    expect(mapAiQuestion(q({ type: "true_false", correct_answer: "có lẽ" })).ok).toBe(false);
  });

  it("fill_blank: một cách viết được chấp nhận, is_correct", () => {
    const out = mapAiQuestion(q({ type: "fill_blank", choices: [], correct_answer: " 4 " }));
    expect(out.ok && out.dto).toMatchObject({ question_type: "fill_blank", answers: [{ answer_text: "4", is_correct: true }] });
    expect(mapAiQuestion(q({ type: "fill_blank", correct_answer: "" })).ok).toBe(false);
  });

  it("câu trống hoặc loại lạ -> không thêm được", () => {
    expect(mapAiQuestion(q({ question: "  " })).ok).toBe(false);
    const other = mapAiQuestion(q({ type: "essay" }));
    expect(!other.ok && other.reason).toMatch(/essay/);
  });
});
