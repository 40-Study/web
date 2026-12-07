import { describe, expect, it } from "vitest";
import { buildQuizReview, isQuizLanguage, parseQuizAnswers } from "./quiz-submission-review";

const starter = JSON.stringify({
  type: "multiple_choice",
  questions: [
    { question: "1 + 1?", answers: ["1", "2", "3", "4"], correctIndex: 1 },
    { question: "Thủ đô?", answers: ["Huế", "Hà Nội", "Đà Nẵng", "Cần Thơ"], correctIndex: 1 },
  ],
});

describe("parseQuizAnswers", () => {
  it("đọc chỉ số đáp án từ JSON bài nộp đã chấm", () => {
    expect(parseQuizAnswers('{"answers":[0,1],"correct":1,"score":50,"total":2}')).toEqual([0, 1]);
  });

  it("chỉ số không hợp lệ thành -1; không phải JSON trắc nghiệm thì null", () => {
    expect(parseQuizAnswers('{"answers":[null,"b",2]}')).toEqual([-1, -1, 2]);
    expect(parseQuizAnswers("print(1)")).toBeNull();
    expect(parseQuizAnswers('{"foo":1}')).toBeNull();
    expect(parseQuizAnswers("")).toBeNull();
  });
});

describe("isQuizLanguage", () => {
  it("json (không phân biệt hoa thường) là trắc nghiệm", () => {
    expect(isQuizLanguage("json")).toBe(true);
    expect(isQuizLanguage(" JSON ")).toBe(true);
    expect(isQuizLanguage("python")).toBe(false);
    expect(isQuizLanguage(undefined)).toBe(false);
  });
});

describe("buildQuizReview", () => {
  it("ghép đáp án đã chọn với đề: đúng / sai kèm đáp án đúng", () => {
    const [first, second] = buildQuizReview(starter, [0, 1]);
    expect(first).toMatchObject({
      number: 1,
      question: "1 + 1?",
      chosen: { letter: "A", text: "1" },
      correct: { letter: "B", text: "2" },
      isCorrect: false,
    });
    expect(second).toMatchObject({ chosen: { letter: "B", text: "Hà Nội" }, isCorrect: true });
  });

  it("câu bỏ trống: chosen null, tính là sai", () => {
    const rows = buildQuizReview(starter, [1]);
    expect(rows).toHaveLength(2);
    expect(rows[1].chosen).toBeNull();
    expect(rows[1].isCorrect).toBe(false);
  });

  it("không có đề: chỉ còn đáp án đã chọn (theo chữ cái), không biết đúng sai", () => {
    const rows = buildQuizReview(undefined, [2, 0]);
    expect(rows.map((r) => r.chosen?.letter)).toEqual(["C", "A"]);
    expect(rows.every((r) => r.correct === null && !r.isCorrect)).toBe(true);
  });
});
