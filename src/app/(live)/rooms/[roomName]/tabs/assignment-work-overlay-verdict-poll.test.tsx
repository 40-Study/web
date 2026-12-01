import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Backend#138: POST /submissions trả 201 + dòng `pending`, chấm nền. Màn làm bài phải hỏi lại
 * GET /submissions/:id tới khi có verdict; `system_error` = máy chấm sập, bài không được tính.
 */
const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/meet/RichTextEditor", () => ({
  default: () => null,
  RichTextViewer: ({ content }: { content: string }) => <span>{content}</span>,
}));
vi.mock("@/lib/meet/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/meet/api")>("@/lib/meet/api");
  return { ...actual, api: { get, post } };
});

import AssignmentWorkOverlay from "./AssignmentWorkOverlay";

const SANDBOX = {
  assignment: { id: "a1", title: "T", description: "Đề", starter_code: "print(1)", language: ["python"] },
  sample_tests: [],
};
const SYSTEM_ERROR_MESSAGE = "Máy chấm đang không sẵn sàng. Bài nộp chưa được tính, hãy nộp lại.";

function sub(verdict: string, extra: Record<string, unknown> = {}) {
  return { id: "s1", assignment_id: "a1", language: "python", code: "print(1)", verdict, test_cases_passed: 0, total_test_cases: 0, ...extra };
}

/** `mine` = GET /submissions/my/:id; `byId` = các lần GET /submissions/s1 lần lượt (lặp phần tử cuối). */
function mockBackend({ mine = [] as unknown[], byId = [] as unknown[] } = {}) {
  let i = 0;
  get.mockImplementation(async (path: string) => {
    if (path.includes("/sandbox")) return SANDBOX;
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
const verdictText = () => screen.queryByTestId("live-submission-verdict")?.textContent;

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function renderAndSubmit() {
  const view = render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);
  await flush();
  fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
  await flush();
  return view;
}

beforeEach(() => {
  vi.useFakeTimers();
  get.mockReset();
  post.mockReset();
  post.mockResolvedValue({ message: "Submission created, processing...", data: sub("pending") });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AssignmentWorkOverlay — verdict bài nộp code (chấm nền)", () => {
  it("hỏi GET /submissions/:id tới khi hết pending rồi hiện verdict cuối", async () => {
    mockBackend({ byId: [sub("pending"), sub("wrong_answer", { test_cases_passed: 2, total_test_cases: 3 })] });
    await renderAndSubmit();

    expect(verdictText()).toBe("Đang chấm bài...");

    await flush(1_500);
    expect(pollCalls()).toBe(1);
    expect(verdictText()).toBe("Đang chấm bài...");

    await flush(1_500);
    expect(verdictText()).toBe("Kết quả: Sai kết quả · 2/3 test đạt");
    expect(screen.getByText("Đã nộp")).toBeTruthy();

    await flush(10_000);
    expect(pollCalls()).toBe(2);
  });

  it("bài nộp có `tests`: hiện từng test như bài học, test ẩn không lộ đầu vào/đáp án", async () => {
    mockBackend({
      byId: [
        sub("wrong_answer", {
          test_cases_passed: 1,
          total_test_cases: 2,
          tests: [
            { number: 1, hidden: false, status: "accepted", input: "1 2", output: "3", expected: "3", execution_time_ms: 12 },
            { number: 2, hidden: true, status: "time_limit_exceeded", execution_time_ms: 2000 },
          ],
        }),
      ],
    });
    await renderAndSubmit();
    await flush(1_500);

    const tests = screen.getByTestId("assignment-submission-tests");
    expect(tests.className).toContain("dark");
    expect(within(tests).getByText("Test 1 · Chấp nhận · 12 ms")).toBeTruthy();
    expect(within(tests).getByText("ĐẦU VÀO")).toBeTruthy();
    fireEvent.click(within(tests).getByRole("button", { name: "Test 2" }));
    expect(within(tests).getByText("Test 2 · Quá thời gian · 2000 ms")).toBeTruthy();
    expect(within(tests).getByText("Test ẩn. Đầu vào và đáp án được giữ kín.")).toBeTruthy();
    // Dòng tóm tắt chỉ có một (của banner), bảng test không lặp lại.
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("bài nộp không có `tests` (dữ liệu cũ): không có bảng test", async () => {
    mockBackend({ byId: [sub("wrong_answer", { test_cases_passed: 0, total_test_cases: 3 })] });
    await renderAndSubmit();
    await flush(1_500);
    expect(screen.queryByTestId("assignment-submission-tests")).toBeNull();
  });

  it("bài trước còn đang chấm: khoá nút Nộp bài, có kết quả thì mở lại", async () => {
    mockBackend({ byId: [sub("pending"), sub("accepted", { test_cases_passed: 3, total_test_cases: 3 })] });
    await renderAndSubmit();
    const submit = () => screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement;

    expect(verdictText()).toBe("Đang chấm bài...");
    expect(submit().disabled).toBe(true);
    expect(screen.getByTestId("submit-locked-hint").textContent).toBe("Bài nộp trước đang được chấm");
    fireEvent.click(submit());
    expect(post).toHaveBeenCalledTimes(1);

    await flush(3_000);
    expect(verdictText()).toBe("Kết quả: Đạt toàn bộ test · 3/3 test đạt");
    expect(submit().disabled).toBe(false);
    expect(screen.queryByTestId("submit-locked-hint")).toBeNull();
  });

  it("chấm quá lâu (hết thời gian theo dõi): mở lại nút Nộp bài để không bị khoá mãi", async () => {
    mockBackend({ byId: [sub("pending")] });
    await renderAndSubmit();
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(true);
    await flush(120_000);
    expect(verdictText()).toBe("Đang chấm, kiểm tra lại sau.");
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("lỗi biên dịch chỉ hiện một lần (ở banner), không lặp lại trong từng test", async () => {
    const compiler = "main.cpp:2:52: error: expected ';' before '}' token";
    mockBackend({
      byId: [
        sub("compilation_error", {
          total_test_cases: 2,
          compile_output: compiler,
          tests: [
            { number: 1, hidden: false, status: "compilation_error", input: "1 2", error: compiler },
            { number: 2, hidden: true, status: "compilation_error" },
          ],
        }),
      ],
    });
    await renderAndSubmit();
    await flush(1_500);

    expect(screen.getAllByText(compiler)).toHaveLength(1);
    expect(screen.getByTestId("live-submission-error-detail").textContent).toBe(compiler);
    expect(within(screen.getByTestId("assignment-submission-tests")).getByText("Test 1 · Lỗi biên dịch")).toBeTruthy();
  });

  it("lỗi biên dịch: hiện thông báo của trình biên dịch khi bài nộp có `compile_output`", async () => {
    const compiler = "main.cpp:2:52: error: expected ';' before '}' token";
    mockBackend({ byId: [sub("compilation_error", { total_test_cases: 4, compile_output: compiler })] });
    await renderAndSubmit();
    await flush(1_500);

    expect(verdictText()).toContain("Kết quả: Lỗi biên dịch · 0/4 test đạt");
    expect(screen.getByTestId("live-submission-error-detail").textContent).toBe(compiler);
  });

  it("system_error: báo máy chấm không sẵn sàng, không 'Đã nộp', nút Nộp bài vẫn bấm được", async () => {
    mockBackend({ byId: [sub("system_error")] });
    await renderAndSubmit();
    await flush(1_500);

    expect(verdictText()).toBe(SYSTEM_ERROR_MESSAGE);
    expect(screen.queryByText("Đã nộp")).toBeNull();
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("mở lại màn: bài mới nhất system_error hiện cùng thông báo, không 'Đã nộp', không hỏi lại", async () => {
    mockBackend({ mine: [sub("system_error")] });
    render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);
    await flush();

    expect(verdictText()).toBe(SYSTEM_ERROR_MESSAGE);
    expect(screen.queryByText("Đã nộp")).toBeNull();
    expect((screen.getByRole("button", { name: "Nộp bài" }) as HTMLButtonElement).disabled).toBe(false);
    await flush(5_000);
    expect(pollCalls()).toBe(0);
  });

  it("mở lại màn: bài mới nhất còn pending thì tiếp tục hỏi tới khi có verdict", async () => {
    mockBackend({ mine: [sub("pending")], byId: [sub("accepted", { test_cases_passed: 3, total_test_cases: 3 })] });
    render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);
    await flush();
    expect(verdictText()).toBe("Đang chấm bài...");

    await flush(1_500);
    expect(verdictText()).toBe("Kết quả: Đạt toàn bộ test · 3/3 test đạt");
  });

  it("bấm 'Chạy thử' khi bài vẫn pending: verdict cuối về sau đó vẫn hiện (chưa từng được hiển thị)", async () => {
    mockBackend({ mine: [sub("pending")], byId: [sub("accepted", { test_cases_passed: 3, total_test_cases: 3 })] });
    render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);
    await flush();
    post.mockResolvedValue({ output: "1\n", verdict: "accepted" });
    fireEvent.click(screen.getByRole("button", { name: "Chạy thử" }));
    await flush();
    expect(verdictText()).toBeUndefined(); // đang chạy thử: kết quả nộp cũ bị ẩn

    await flush(1_500);
    expect(verdictText()).toBe("Kết quả: Đạt toàn bộ test · 3/3 test đạt");
  });

  it("đóng màn (unmount) thì dừng hỏi", async () => {
    mockBackend({ byId: [sub("pending")] });
    const { unmount } = await renderAndSubmit();
    await flush(1_500);
    expect(pollCalls()).toBe(1);

    unmount();
    await flush(30_000);
    expect(pollCalls()).toBe(1);
  });

  it("mở lại màn: bài nộp mới nhất bị nộp muộn hiện ghi chú đã trừ điểm; không có `is_late` thì không hiện", async () => {
    mockBackend({ mine: [sub("accepted", { test_cases_passed: 4, total_test_cases: 4, score: 80, is_late: true, late_penalty_percent: 20 })] });
    const view = render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);
    await flush();
    expect(screen.getByTestId("live-submission-late").textContent).toBe("Nộp muộn, đã trừ 20% điểm.");
    expect(pollCalls()).toBe(0);
    view.unmount();

    mockBackend({ mine: [sub("accepted", { test_cases_passed: 4, total_test_cases: 4 })] });
    render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />);
    await flush();
    expect(screen.queryByTestId("live-submission-late")).toBeNull();
  });

  it("system_error: bấm Thoát hiện hộp xác nhận, không báo đã nộp (onClose(true))", async () => {
    mockBackend({ mine: [sub("system_error")] });
    const onClose = vi.fn();
    render(<AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={onClose} />);
    await flush();

    fireEvent.click(screen.getByRole("button", { name: "Thoát" }));

    expect(screen.getByText(/Bạn chưa nộp bài/)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("StrictMode (effect chạy hai lần): mỗi nhịp chỉ một lần hỏi", async () => {
    mockBackend({ byId: [sub("pending")] });
    render(
      <StrictMode>
        <AssignmentWorkOverlay assignmentId="a1" title="T" userId="u1" onClose={() => {}} />
      </StrictMode>,
    );
    await flush();
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài" }));
    await flush();

    await flush(1_500);
    expect(pollCalls()).toBe(1);
    await flush(1_500);
    expect(pollCalls()).toBe(2);
  });

  it("quá ~2 phút vẫn pending: dừng hỏi, hiện trạng thái trung tính (không phải lỗi)", async () => {
    mockBackend({ byId: [sub("pending")] });
    await renderAndSubmit();

    await flush(120_000);
    expect(pollCalls()).toBe(80);
    expect(verdictText()).toBe("Đang chấm, kiểm tra lại sau.");
    expect(screen.queryByText(/Lỗi/)).toBeNull();

    await flush(30_000);
    expect(pollCalls()).toBe(80);
  });
});
