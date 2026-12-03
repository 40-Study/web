import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudyQuizSet, StudyQuizSubmitResponse } from "@/types/study-session-analytics";

const submitMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: { submitIntervention: submitMock },
}));

import { StudyQuizModal } from "./study-quiz-modal";

const NOW = new Date("2026-12-03T03:00:00Z");

function makeQuizSet(durationMs = 120_000, issuedOffsetMs = 0): StudyQuizSet {
  const issued = NOW.getTime() + issuedOffsetMs;
  return {
    id: "qs-1",
    issued_at: new Date(issued).toISOString(),
    deadline: new Date(issued + durationMs).toISOString(),
    window_start: 60,
    window_end: 360,
    questions: [
      {
        id: "q1",
        question: "Điều kiện dừng của đệ quy dùng để làm gì?",
        options: ["Tránh đệ quy vô hạn", "Tăng tốc độ", "Giảm bộ nhớ", "Đổi kiểu dữ liệu"],
        concept_tag: "base case",
        source_start: 95,
        source_end: 130,
      },
      {
        id: "q2",
        question: "Stack overflow xảy ra khi nào?",
        options: ["Thiếu base case", "Thừa biến", "Dùng vòng lặp", "Dùng hằng số"],
        concept_tag: "call stack",
        source_start: 200,
        source_end: 240,
      },
    ],
  };
}

const response: StudyQuizSubmitResponse = {
  correct: 1,
  total: 2,
  timed_out: false,
  results: [
    { question_id: "q1", choice: 0, correct_answer: 0, is_correct: true, explanation: "Base case chặn đệ quy vô hạn.", concept_tag: "base case", source_start: 95, source_end: 130 },
    { question_id: "q2", choice: null, correct_answer: 0, is_correct: false, explanation: "Thiếu base case gây tràn stack.", concept_tag: "call stack", source_start: 200, source_end: 240 },
  ],
};

function setup(overrides: Partial<Parameters<typeof StudyQuizModal>[0]> = {}) {
  const props = {
    quizSet: makeQuizSet(),
    onSubmitted: vi.fn(),
    onClose: vi.fn(),
    onActiveInteraction: vi.fn(),
    ...overrides,
  };
  render(<StudyQuizModal {...props} />);
  return props;
}

const flush = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  submitMock.mockReset();
  submitMock.mockResolvedValue(response);
});
afterEach(() => vi.useRealTimers());

describe("StudyQuizModal", () => {
  it("là dialog có nhãn, hiện câu hỏi và đồng hồ 02:00, chưa lộ đáp án đúng", () => {
    setup();
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Kiểm tra nhanh 2 phút" })).toBeTruthy();
    expect(screen.getByText(/Điều kiện dừng của đệ quy/)).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(8);
    expect(screen.getByRole("timer").textContent).toBe("02:00");
    expect(screen.queryByText("Đáp án đúng")).toBeNull();
    expect(screen.queryByTestId("study-quiz-score")).toBeNull();
    expect(document.querySelector("[data-correct]")).toBeNull();
  });

  it("đếm ngược theo thời gian thực và tự nộp đúng một lần khi về 00:00", async () => {
    const props = setup();
    fireEvent.click(screen.getAllByRole("radio")[0]);
    await flush(30_000);
    expect(screen.getByRole("timer").textContent).toBe("01:30");
    expect(submitMock).not.toHaveBeenCalled();

    await flush(90_000);
    expect(submitMock).toHaveBeenCalledTimes(1);
    expect(submitMock).toHaveBeenCalledWith("qs-1", [
      { question_id: "q1", choice: 0 },
      { question_id: "q2", choice: null },
    ]);
    expect(props.onSubmitted).toHaveBeenCalledTimes(1);
    expect(props.onSubmitted).toHaveBeenCalledWith(response);
    await flush(10_000);
    expect(submitMock).toHaveBeenCalledTimes(1);
  });

  it("nộp tay rồi hết giờ vẫn chỉ gọi nộp một lần", async () => {
    const props = setup();
    fireEvent.click(screen.getAllByRole("radio")[0]);
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush(0);
    expect(screen.getByTestId("study-quiz-score").textContent).toBe("Đúng 1/2 câu");
    await flush(130_000);
    expect(submitMock).toHaveBeenCalledTimes(1);
    expect(props.onSubmitted).toHaveBeenCalledTimes(1);
  });

  it("đồng hồ tính từ lúc nhận quiz, không lấy mốc deadline tuyệt đối: lệch đồng hồ hay trễ sinh câu hỏi không ăn vào 2 phút", async () => {
    // server stamp 1 giờ trước (đồng hồ máy học viên chạy nhanh) hoặc 40 giây trước (sinh câu hỏi chậm)
    for (const issuedOffsetMs of [-3_600_000, -40_000, 3_600_000]) {
      const { unmount } = render(
        <StudyQuizModal
          quizSet={makeQuizSet(120_000, issuedOffsetMs)}
          onSubmitted={vi.fn()}
          onClose={vi.fn()}
          onActiveInteraction={vi.fn()}
        />
      );
      expect(screen.getByRole("timer").textContent).toBe("02:00");
      await flush(0);
      expect(submitMock).not.toHaveBeenCalled();
      unmount();
    }
  });

  it("khoảng deadline - issued_at ngắn hơn 2 phút thì đếm theo khoảng đó; khoảng vô lý thì dùng 2 phút", async () => {
    const { unmount } = render(
      <StudyQuizModal quizSet={makeQuizSet(45_000)} onSubmitted={vi.fn()} onClose={vi.fn()} onActiveInteraction={vi.fn()} />
    );
    expect(screen.getByRole("timer").textContent).toBe("00:45");
    unmount();
    render(
      <StudyQuizModal quizSet={makeQuizSet(-5_000)} onSubmitted={vi.fn()} onClose={vi.fn()} onActiveInteraction={vi.fn()} />
    );
    expect(screen.getByRole("timer").textContent).toBe("02:00");
    await flush(0);
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("sau khi nộp hiện điểm, đáp án đúng, giải thích và liên kết [MM:SS] tua video", async () => {
    const onSeek = vi.fn();
    const props = setup({ onSeek });
    fireEvent.click(screen.getAllByRole("radio")[0]);
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush(0);

    expect(screen.getByRole("heading", { name: "Kết quả câu hỏi kiểm tra" })).toBeTruthy();
    expect(screen.getByText("Base case chặn đệ quy vô hạn.")).toBeTruthy();
    expect(screen.getByText("Thiếu base case gây tràn stack.")).toBeTruthy();
    expect(screen.getAllByText("Đáp án đúng")).toHaveLength(2);
    expect(screen.getByText("Bạn chưa chọn đáp án cho câu này.")).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Xem lại đoạn giảng tại 01:35" }));
    expect(onSeek).toHaveBeenCalledWith(95);
    expect(screen.getByText("[03:20]")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("không có onSeek thì mốc thời gian chỉ là chữ, không phải nút", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush(0);
    expect(screen.getByText("[01:35]").tagName).toBe("SPAN");
  });

  it("báo onActiveInteraction khi chuột hoặc phím hoạt động trong modal", () => {
    const props = setup();
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseMove(dialog);
    expect(props.onActiveInteraction).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(screen.getAllByRole("radio")[1]);
    expect(props.onActiveInteraction).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(dialog, { key: "a" });
    expect(props.onActiveInteraction).toHaveBeenCalledTimes(3);
  });

  it("phím gõ trong modal không lọt tới phím tắt toàn trang (Space/K/mũi tên/B/N/T)", () => {
    setup();
    const pageShortcut = vi.fn();
    window.addEventListener("keydown", pageShortcut);
    try {
      const radio = screen.getAllByRole("radio")[0];
      for (const key of [" ", "k", "ArrowRight", "b", "n", "t"]) fireEvent.keyDown(radio, { key });
      fireEvent.keyDown(screen.getByRole("button", { name: "Nộp bài" }), { key: " " });
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Tab" });
      expect(pageShortcut).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", pageShortcut);
    }
  });

  it("nộp qua form (Enter trong ô chọn) vẫn hoạt động khi đã chặn phím lọt ra ngoài", async () => {
    setup();
    fireEvent.click(screen.getAllByRole("radio")[0]);
    const form = screen.getByRole("dialog").querySelector("form") as HTMLFormElement;
    fireEvent.submit(form);
    await flush(0);
    expect(submitMock).toHaveBeenCalledTimes(1);
  });

  it("mousemove chỉ báo tối đa một lần mỗi 500ms, chuột bấm và phím báo ngay", async () => {
    const props = setup();
    const dialog = screen.getByRole("dialog");
    fireEvent.mouseMove(dialog);
    fireEvent.mouseMove(dialog);
    fireEvent.mouseMove(dialog);
    expect(props.onActiveInteraction).toHaveBeenCalledTimes(1);
    await flush(600);
    fireEvent.mouseMove(dialog);
    expect(props.onActiveInteraction).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(dialog, { key: "a" });
    fireEvent.keyDown(dialog, { key: "b" });
    expect(props.onActiveInteraction).toHaveBeenCalledTimes(4);
  });

  it("Escape không đóng khi đang làm bài, chỉ đóng sau khi có kết quả", async () => {
    const props = setup();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush(0);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("giữ focus trong dialog khi Tab ở nút cuối", () => {
    setup();
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    const radios = screen.getAllByRole("radio");
    const submit = screen.getByRole("button", { name: "Nộp bài" });
    submit.focus();
    fireEvent.keyDown(submit, { key: "Tab" });
    expect(document.activeElement).toBe(radios[0]);
    fireEvent.keyDown(radios[0], { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(submit);
  });

  it("nộp lỗi thì báo và cho nộp lại, không tự lặp vô hạn", async () => {
    submitMock.mockRejectedValueOnce(new Error("network"));
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush(0);
    expect(screen.getByRole("alert").textContent).toContain("Chưa nộp được bài");
    expect(props.onSubmitted).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Thử nộp lại" }));
    await flush(0);
    expect(submitMock).toHaveBeenCalledTimes(2);
    expect(props.onSubmitted).toHaveBeenCalledTimes(1);
  });
});
