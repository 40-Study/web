import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const signals = vi.hoisted(() => ({ value: { suspicion: 0, position: 312, resetSuspicion: vi.fn() } }));
const triggerMock = vi.hoisted(() => vi.fn());
const submitMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-study-signals", () => ({ useStudySignals: () => signals.value }));
vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: { triggerIntervention: triggerMock, submitIntervention: submitMock },
}));

import { ApiError } from "@/lib/errors";
import { VodAttentionQuiz } from "./vod-attention-quiz";

const quizSet = {
  id: "qs-1",
  issued_at: new Date().toISOString(),
  deadline: new Date(Date.now() + 120_000).toISOString(),
  window_start: 12,
  window_end: 312,
  questions: [{ id: "q1", question: "Base case để làm gì?", options: ["A1", "B1", "C1", "D1"], concept_tag: "base case", source_start: 95, source_end: 130 }],
};

function makeMedia() {
  return { pause: vi.fn() } as unknown as HTMLVideoElement;
}
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

function setTab(visible: boolean, focused = visible) {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (visible ? "visible" : "hidden") });
  vi.spyOn(document, "hasFocus").mockReturnValue(focused);
}

beforeEach(() => {
  setTab(true);
  signals.value = { suspicion: 0, position: 312, resetSuspicion: vi.fn() };
  triggerMock.mockReset();
  submitMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("VodAttentionQuiz", () => {
  it("rời tab (ẩn hoặc mất focus) thì chưa xin quiz; quay lại tab mới xin", async () => {
    triggerMock.mockResolvedValue(quizSet);
    setTab(false);
    signals.value = { suspicion: 100, position: 312, resetSuspicion: vi.fn() };
    render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    expect(triggerMock).not.toHaveBeenCalled();
    expect(signals.value.resetSuspicion).not.toHaveBeenCalled();

    setTab(true, false); // tab hiện nhưng cửa sổ mất focus
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(triggerMock).not.toHaveBeenCalled();

    setTab(true);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await flush();
    expect(triggerMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("quiz về đúng lúc học viên vừa rời tab: chưa mở modal (chưa chạy 2 phút) tới khi quay lại", async () => {
    let resolve!: (v: typeof quizSet) => void;
    triggerMock.mockReturnValue(new Promise((r) => { resolve = r; }));
    signals.value = { suspicion: 90, position: 312, resetSuspicion: vi.fn() };
    render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    setTab(false);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await act(async () => { resolve(quizSet); });
    await flush();
    expect(screen.queryByRole("dialog")).toBeNull();

    setTab(true);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("đã mở modal thì rời tab giữa chừng không làm mất bài đang làm", async () => {
    triggerMock.mockResolvedValue(quizSet);
    signals.value = { suspicion: 90, position: 312, resetSuspicion: vi.fn() };
    render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    fireEvent.click(screen.getAllByRole("radio")[2]);
    setTab(false);
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(screen.getAllByRole("radio")[2].getAttribute("aria-checked")).toBe("true");
  });

  it("đổi bài khi đang chờ quiz: không pause video element dùng chung và không mở modal", async () => {
    let resolve!: (v: typeof quizSet) => void;
    triggerMock.mockReturnValue(new Promise((r) => { resolve = r; }));
    signals.value = { suspicion: 90, position: 312, resetSuspicion: vi.fn() };
    const media = makeMedia();
    const { unmount } = render(<VodAttentionQuiz lessonId="l1" media={media} onSeek={vi.fn()} />);
    await flush();
    const signal = triggerMock.mock.calls[0][3] as AbortSignal;
    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => { resolve(quizSet); });
    expect(media.pause).not.toHaveBeenCalled();
  });

  it("điểm nghi ngờ thấp: không xin quiz", async () => {
    render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    expect(triggerMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("vượt ngưỡng: xin quiz theo lesson_id + mốc video, tạm dừng video và mở modal", async () => {
    triggerMock.mockResolvedValue(quizSet);
    signals.value = { suspicion: 90, position: 312, resetSuspicion: vi.fn() };
    const media = makeMedia();
    render(<VodAttentionQuiz lessonId="l1" media={media} onSeek={vi.fn()} />);
    await flush();
    expect(triggerMock).toHaveBeenCalledWith({ lesson_id: "l1" }, 312, expect.any(String), expect.any(AbortSignal));
    expect(signals.value.resetSuspicion).toHaveBeenCalled();
    expect(media.pause).toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Base case để làm gì\?/)).toBeTruthy();
  });

  it("không có quiz (204/409): không hiện modal và không gọi lại trong thời gian cooldown", async () => {
    triggerMock.mockResolvedValue(null);
    signals.value = { suspicion: 90, position: 312, resetSuspicion: vi.fn() };
    const { rerender } = render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    expect(screen.queryByRole("dialog")).toBeNull();
    signals.value = { suspicion: 95, position: 330, resetSuspicion: signals.value.resetSuspicion };
    rerender(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    expect(triggerMock).toHaveBeenCalledTimes(1);
  });

  it("tính năng không khả dụng (403): tắt im lặng, không ném lỗi", async () => {
    triggerMock.mockRejectedValue(new ApiError(403, "FORBIDDEN", "no"));
    signals.value = { suspicion: 90, position: 10, resetSuspicion: vi.fn() };
    render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={vi.fn()} />);
    await flush();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("chưa có video element thì không làm gì", async () => {
    signals.value = { suspicion: 99, position: 10, resetSuspicion: vi.fn() };
    render(<VodAttentionQuiz lessonId="l1" media={null} onSeek={vi.fn()} />);
    await flush();
    expect(triggerMock).not.toHaveBeenCalled();
  });

  it("bấm [MM:SS] ở kết quả: đóng quiz và tua video", async () => {
    triggerMock.mockResolvedValue(quizSet);
    submitMock.mockResolvedValue({
      correct: 0, total: 1, timed_out: false,
      results: [{ question_id: "q1", choice: 1, correct_answer: 0, is_correct: false, explanation: "Vì base case.", concept_tag: "base case", source_start: 95, source_end: 130 }],
    });
    signals.value = { suspicion: 90, position: 312, resetSuspicion: vi.fn() };
    const onSeek = vi.fn();
    render(<VodAttentionQuiz lessonId="l1" media={makeMedia()} onSeek={onSeek} />);
    await flush();
    fireEvent.click(screen.getAllByRole("radio")[1]);
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Xem lại đoạn giảng tại 01:35" }));
    expect(onSeek).toHaveBeenCalledWith(95);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
