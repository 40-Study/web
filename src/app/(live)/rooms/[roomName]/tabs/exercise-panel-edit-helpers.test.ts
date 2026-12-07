import { describe, expect, it } from "vitest";
import {
  essayConfigOf,
  exerciseKindOf,
  filledTestCases,
  multipleChoiceQuestionsOf,
  scheduleTimeOf,
} from "./exercise-panel-edit-helpers";

describe("exerciseKindOf", () => {
  it("nhận ra bài tự luận và trắc nghiệm theo JSON của starter_code", () => {
    expect(exerciseKindOf(JSON.stringify({ type: "essay", minWords: 50 }))).toBe("essay");
    expect(exerciseKindOf(JSON.stringify({ type: "multiple_choice", questions: [] }))).toBe("multiple_choice");
  });

  it("code mẫu, rỗng hoặc JSON hỏng đều là bài code", () => {
    expect(exerciseKindOf("print('hi')")).toBe("code");
    expect(exerciseKindOf("")).toBe("code");
    expect(exerciseKindOf(undefined)).toBe("code");
    expect(exerciseKindOf("{not json")).toBe("code");
    expect(exerciseKindOf('{"type":"other"}')).toBe("code");
  });
});

describe("essayConfigOf", () => {
  it("đọc giới hạn số từ đã lưu", () => {
    expect(essayConfigOf(JSON.stringify({ type: "essay", minWords: 50, maxWords: 500 }))).toEqual({ minWords: 50, maxWords: 500 });
  });
  it("thiếu hoặc sai kiểu thì bỏ qua", () => {
    expect(essayConfigOf(JSON.stringify({ type: "essay", minWords: "x" }))).toEqual({ minWords: undefined, maxWords: undefined });
    expect(essayConfigOf("code")).toEqual({ minWords: undefined, maxWords: undefined });
  });
});

describe("multipleChoiceQuestionsOf", () => {
  it("đọc lại các câu đã lưu", () => {
    const stored = JSON.stringify({
      type: "multiple_choice",
      questions: [
        { question: "Q1", answers: ["a", "b", "c", "d"], correctIndex: 2 },
        { question: "Q2", answers: ["w", "x", "y", "z"], correctIndex: 1 },
      ],
    });
    expect(multipleChoiceQuestionsOf(stored)).toEqual([
      { question: "Q1", answers: ["a", "b", "c", "d"], correctIndex: 2 },
      { question: "Q2", answers: ["w", "x", "y", "z"], correctIndex: 1 },
    ]);
  });

  it("đọc được bài cũ lưu một câu phẳng và bù đủ 4 đáp án", () => {
    const legacy = JSON.stringify({ type: "multiple_choice", question: "Q", answers: ["a", "b"], correctIndex: 1 });
    expect(multipleChoiceQuestionsOf(legacy)).toEqual([{ question: "Q", answers: ["a", "b", "", ""], correctIndex: 1 }]);
  });

  it("không có câu nào thì trả một câu trống", () => {
    expect(multipleChoiceQuestionsOf("")).toEqual([{ question: "", answers: ["", "", "", ""], correctIndex: 0 }]);
  });
});

describe("scheduleTimeOf", () => {
  it("đổi mốc hẹn giờ sang HH:mm theo giờ máy", () => {
    const d = new Date(2026, 11, 7, 9, 5);
    expect(scheduleTimeOf(d.toISOString())).toBe("09:05");
  });
  it("trống hoặc sai định dạng thì rỗng", () => {
    expect(scheduleTimeOf(undefined)).toBe("");
    expect(scheduleTimeOf("không phải ngày")).toBe("");
  });
});

describe("filledTestCases", () => {
  it("bỏ test thiếu đầu vào hoặc kết quả mong đợi", () => {
    const rows = [
      { input: "1 2", expected_output: "3" },
      { input: " ", expected_output: "3" },
      { input: "4", expected_output: "" },
    ];
    expect(filledTestCases(rows)).toEqual([rows[0]]);
  });
});
