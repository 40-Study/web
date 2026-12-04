import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Nộp tự luận / trắc nghiệm phải hiện trạng thái và điểm ngay, không cần tải lại:
 * - tự luận: POST /submissions trả `{ message, data }`, bài nộp nằm trong `data`;
 * - trắc nghiệm: bài nộp về `pending`, điểm có sau khi GET /submissions/:id hết đang chấm (không đoán thời gian chấm);
 * - học viên không nhận `correctIndex` (backend ẩn đáp án đúng) mà màn vẫn hiển thị và chấm điểm bình thường.
 */
const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const essayAnswer = vi.hoisted(() => ({ value: "" }));

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/meet/RichTextEditor", () => ({
  // Ô soạn tự luận: dùng textarea để test nhập được câu trả lời.
  default: ({ onChange }: { onChange: (v: string) => void }) => (
    <textarea aria-label="essay" defaultValue={essayAnswer.value} onChange={(e) => onChange(e.target.value)} />
  ),
  RichTextViewer: ({ content }: { content: string }) => <span>{content}</span>,
}));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get, post } };
});

import AssignmentWorkOverlay from "./AssignmentWorkOverlay";

const ESSAY = JSON.stringify({ type: "essay", minWords: 0, maxWords: 500 });
// Như backend trả cho học viên: không có `correctIndex`.
const MC_STUDENT = JSON.stringify({
  type: "multiple_choice",
  questions: [
    { question: "2+2?", answers: ["Bốn", "Năm"] },
    { question: "3+3?", answers: ["Sáu", "Bảy"] },
  ],
});

function sub(language: string, verdict: string, extra: Record<string, unknown> = {}) {
  return { id: "s1", assignment_id: "a1", user_id: "u1", language, code: "", verdict, score: 0, test_cases_passed: 0, total_test_cases: 0, ...extra };
}

function mockBackend(starterCode: string, { mine = [] as unknown[], byId = [] as unknown[] } = {}) {
  let i = 0;
  get.mockImplementation(async (path: string) => {
    if (path.includes("/sandbox")) {
      return { assignment: { id: "a1", title: "Bài", starter_code: starterCode, language: [] }, sample_tests: [] };
    }
    if (path.startsWith("/submissions/my/")) return { data: mine };
    if (path === "/submissions/s1") {
      const next = byId[Math.min(i, byId.length - 1)];
      i += 1;
      return { data: next };
    }
    throw new Error(`unexpected GET ${path}`);
  });
}

const pollCalls = () => get.mock.calls.filter(([p]) => p === "/submissions/s1").length;

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset();
  post.mockReset();
  essayAnswer.value = "";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AssignmentWorkOverlay — nộp tự luận", () => {
  it("hiện 'Đã nộp' ngay từ `data` của phản hồi, không cần tải lại", async () => {
    mockBackend(ESSAY, { byId: [sub("text", "accepted", { code: "Câu trả lời" })] });
    post.mockResolvedValue({ message: "Submission created, processing...", data: sub("text", "pending", { code: "Câu trả lời" }) });
    render(<AssignmentWorkOverlay assignmentId="a1" title="Bài" userId="u1" onClose={() => {}} />);
    await flush();
    expect(screen.queryByText("Đã nộp")).toBeNull();

    fireEvent.change(screen.getByLabelText("essay"), { target: { value: "Câu trả lời" } });
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush();

    expect(post).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Đã nộp")).toBeTruthy();
    // Chỉ một lần GET /submissions/my lúc mở màn: trạng thái không đến từ việc tải lại danh sách bài nộp.
    expect(get.mock.calls.filter(([p]) => String(p).startsWith("/submissions/my/"))).toHaveLength(1);

    // Dòng `pending` được hỏi lại tới khi backend ghi nhận xong.
    await flush(1_500);
    expect(pollCalls()).toBe(1);
    expect(screen.getByText("Đã nộp")).toBeTruthy();
  });
});

describe("AssignmentWorkOverlay — nộp trắc nghiệm", () => {
  async function renderAndSubmitMC() {
    render(<AssignmentWorkOverlay assignmentId="a1" title="Bài" userId="u1" onClose={() => {}} />);
    await flush();
    fireEvent.click(screen.getByText("Bốn"));
    fireEvent.click(screen.getByText("Bảy"));
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush();
  }

  it("hiện 'Đang chấm' tới khi poll trả kết quả rồi hiện điểm, kể cả khi chấm lâu hơn 500 ms", async () => {
    const graded = sub("json", "wrong_answer", {
      code: JSON.stringify({ answers: [0, 1], score: 50, correct: 1, total: 2 }),
      score: 50,
      test_cases_passed: 1,
      total_test_cases: 2,
    });
    mockBackend(MC_STUDENT, { byId: [sub("json", "pending"), sub("json", "running"), graded] });
    post.mockResolvedValue({ message: "Submission created, processing...", data: sub("json", "pending") });

    await renderAndSubmitMC();
    expect(JSON.parse(post.mock.calls[0][1].code)).toEqual({ answers: [0, 1] });
    expect(screen.getByText("Đã nộp")).toBeTruthy();
    expect(screen.getByTestId("mc-grading").textContent).toBe("Đang chấm bài...");
    // Dòng `pending` có `score: 0`: không được hiện thành điểm 0.
    expect(screen.queryByTestId("mc-score")).toBeNull();
    expect(screen.queryByText(/0đ/)).toBeNull();
    // Bài đang chấm: khoá nút nộp lại.
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(true);

    await flush(1_500);
    await flush(1_500);
    expect(screen.getByTestId("mc-grading").textContent).toBe("Đang chấm bài...");

    await flush(1_500);
    expect(pollCalls()).toBe(3);
    expect(screen.queryByTestId("mc-grading")).toBeNull();
    expect(screen.getByTestId("mc-score").textContent).toBe("Điểm: 50 · Đúng 1/2 câu");
    expect(screen.getByText("50đ")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(false);
    // Không còn đọc lại danh sách bài nộp sau khi nộp.
    expect(get.mock.calls.filter(([p]) => String(p).startsWith("/submissions/my/"))).toHaveLength(1);
  });

  it("chấm quá lâu: hiện trạng thái trung tính và mở lại nút nộp", async () => {
    mockBackend(MC_STUDENT, { byId: [sub("json", "pending")] });
    post.mockResolvedValue({ data: sub("json", "pending") });

    await renderAndSubmitMC();
    await flush(120_000);
    expect(screen.getByTestId("mc-grading").textContent).toBe("Đang chấm, kiểm tra lại sau.");
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("học viên không có `correctIndex`: vẫn hiện câu hỏi/đáp án, không tô đúng/sai, kết quả lấy từ bài nộp", async () => {
    mockBackend(MC_STUDENT, {
      mine: [
        sub("json", "accepted", {
          code: JSON.stringify({ answers: [0, 0], score: 100, correct: 2, total: 2 }),
          score: 100,
          test_cases_passed: 2,
          total_test_cases: 2,
        }),
      ],
    });
    render(<AssignmentWorkOverlay assignmentId="a1" title="Bài" userId="u1" onClose={() => {}} />);
    await flush();

    for (const text of ["2+2?", "3+3?", "Bốn", "Năm", "Sáu", "Bảy"]) expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getByTestId("mc-score").textContent).toBe("Điểm: 100 · Đúng 2/2 câu");
    // Không biết đáp án đúng thì không có dấu đúng/sai nào (trước đây mọi đáp án bị coi là sai).
    expect(document.querySelectorAll("polyline[points='20 6 9 17 4 12']")).toHaveLength(0);
    expect(document.querySelectorAll("line[x1='18'][y1='6']")).toHaveLength(0);

    fireEvent.click(screen.getByText("Năm"));
    expect(document.querySelectorAll("line[x1='18'][y1='6']")).toHaveLength(0);
    expect(pollCalls()).toBe(0);
  });
});
