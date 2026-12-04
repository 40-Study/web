/**
 * Lane C (G5/G11): bài code trong bài học có gợi ý AI (lesson_content_id + bài nộp gần nhất), phím tắt editor và
 * bố cục chia màn hình nhớ trên trình duyệt.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorShortcuts } from "@/components/code-workspace/monaco-source-editor";

const get = vi.fn();
const judge = vi.fn();
const codeHint = vi.hoisted(() => vi.fn());
const shortcuts = vi.hoisted(() => ({ current: undefined as EditorShortcuts | undefined }));

vi.mock("@/services/lesson-code.service", () => ({
  lessonCodeService: {
    get: (...a: unknown[]) => get(...a),
    judge: (...a: unknown[]) => judge(...a),
    history: async () => ({ items: [], total: 0 }),
  },
}));
vi.mock("@/services/ai.service", async (orig) => ({
  ...(await orig<typeof import("@/services/ai.service")>()),
  aiService: { codeHint },
}));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (s: { user: { id: string } }) => unknown) => select({ user: { id: "u1" } }),
}));
vi.mock("./non-video-lesson-content", () => ({
  NonVideoLessonContent: () => null,
  useMarkLessonCompleted: () => ({ mutate: vi.fn(), isPending: false, data: undefined }),
}));
vi.mock("@/components/code-workspace/monaco-source-editor", () => ({
  MonacoSourceEditor: (p: { label: string; value: string; onChange: (v: string) => void; shortcuts?: EditorShortcuts }) => {
    shortcuts.current = p.shortcuts;
    return <textarea aria-label={p.label} value={p.value} onChange={(e) => p.onChange(e.target.value)} />;
  },
}));

import { LessonCodeWorkspace } from "./lesson-code-workspace";

const last = { id: "sub9", problem_id: "e1", language: "python", status: "WRONG_ANSWER", score: 0, max_score: 100, passed: 0, total: 1, created_at: "2026-11-29T00:00:00Z", tests: [] };

function renderWorkspace() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LessonCodeWorkspace lessonId="l1" exerciseId="e1" courseId="c1" courseSlug="k" completed={false} contentId="lc1" />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  get.mockReset().mockResolvedValue({
    exercise: { id: "e1", title: "Tổng", description: "", language: ["python"], starter_code: "print(1)", time_limit: 1, memory_limit: 64, pass_percentage: 100, test_cases: [] },
    last_submission: last,
  });
  judge.mockReset().mockResolvedValue(last);
  codeHint.mockReset().mockResolvedValue({ available: true, hint: "Xem lại phép cộng", error_category: "wrong_answer", hint_level: 1 });
});

describe("LessonCodeWorkspace — lane C", () => {
  it("gợi ý AI gửi lesson_content_id + mã đang viết + bài nộp gần nhất", async () => {
    renderWorkspace();
    fireEvent.click(await screen.findByRole("button", { name: /Gợi ý mức 1\/3/ }));
    await screen.findByText("Xem lại phép cộng");
    expect(codeHint.mock.calls[0][0]).toEqual({
      lesson_content_id: "lc1",
      language: "python",
      source_code: "print(1)",
      last_submission_id: "sub9",
      hint_level: 1,
    });
  });

  it("phím tắt editor: chạy thử và nộp bài gọi đúng luồng chấm hiện có", async () => {
    renderWorkspace();
    await screen.findByLabelText("Mã nguồn bài tập");
    shortcuts.current?.onRun?.();
    await waitFor(() => expect(judge).toHaveBeenCalledTimes(1));
    expect(judge.mock.calls[0][3]).toBe(false);
    shortcuts.current?.onSubmit?.();
    await waitFor(() => expect(judge).toHaveBeenCalledTimes(2));
    expect(judge.mock.calls[1][3]).toBe(true);
  });

  it("chọn bố cục: gắn data-layout và nhớ lựa chọn", async () => {
    const { container } = renderWorkspace();
    // ToggleGroup chọn một: mỗi mục là role=radio.
    fireEvent.click(await screen.findByRole("radio", { name: "Code | Kết quả" }));
    expect(container.querySelector(".code-contest-columns")?.getAttribute("data-layout")).toBe("code-output");
    expect(localStorage.getItem("fortex:code-workspace-layout")).toBe("code-output");
  });
});
