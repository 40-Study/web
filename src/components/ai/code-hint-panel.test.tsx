import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const codeHint = vi.hoisted(() => vi.fn());
vi.mock("@/services/ai.service", async (orig) => ({
  ...(await orig<typeof import("@/services/ai.service")>()),
  aiService: { codeHint },
}));

import { CodeHintPanel } from "./code-hint-panel";
import { nextHintLevel } from "./code-hint-levels";

function renderPanel(props: Partial<React.ComponentProps<typeof CodeHintPanel>> = {}) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CodeHintPanel lessonContentId="lc1" language="python" sourceCode="print(1)" lastSubmissionId="sub1" {...props} />
    </QueryClientProvider>
  );
}

// Thân hàm có ngoặc: beforeEach trả về một hàm thì vitest coi đó là teardown và gọi nó (gọi mock không tham số).
beforeEach(() => {
  codeHint.mockReset();
});

describe("nextHintLevel", () => {
  it("tăng dần 1 -> 2 -> 3 rồi hết", () => {
    expect(nextHintLevel([])).toBe(1);
    expect(nextHintLevel([1])).toBe(2);
    expect(nextHintLevel([1, 2])).toBe(3);
    expect(nextHintLevel([1, 2, 3])).toBeNull();
  });
});

describe("CodeHintPanel", () => {
  it("ghi rõ AI không giải hộ; mỗi lần bấm mở mức kế tiếp, gửi source + last_submission_id", async () => {
    codeHint.mockImplementation(async (input: { hint_level: number }) => ({
      available: true,
      hint: `Gợi ý ${input.hint_level}`,
      error_category: "wrong_answer",
      hint_level: input.hint_level,
    }));
    renderPanel();
    expect(screen.getByText(/không giải hộ/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Gợi ý mức 1\/3/ }));
    await screen.findByText("Gợi ý 1");
    expect(codeHint.mock.calls[0][0]).toEqual({
      lesson_content_id: "lc1",
      language: "python",
      source_code: "print(1)",
      last_submission_id: "sub1",
      hint_level: 1,
    });
    expect(screen.getByText("Sai kết quả")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Gợi ý mức 2\/3/ }));
    await screen.findByText("Gợi ý 2");
    fireEvent.click(screen.getByRole("button", { name: /Gợi ý mức 3\/3/ }));
    await screen.findByText("Gợi ý 3");
    expect(screen.getByText(/Đã dùng hết 3 mức/)).toBeTruthy();
    expect(codeHint.mock.calls.map((c) => c[0].hint_level)).toEqual([1, 2, 3]);
  });

  it("AI 503: vẫn hiện loại lỗi tiếng Việt, báo tạm không khả dụng, thử lại xin LẠI đúng mức đó", async () => {
    codeHint.mockResolvedValueOnce({ available: false, hint: null, error_category: "syntax", hint_level: 1 });
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /Gợi ý mức 1\/3/ }));
    await screen.findByText("Lỗi cú pháp / biên dịch");
    expect(screen.getByRole("alert").textContent).toMatch(/Trợ lý AI tạm không khả dụng/);

    codeHint.mockResolvedValueOnce({ available: true, hint: "Thiếu dấu hai chấm", error_category: "syntax", hint_level: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByText("Thiếu dấu hai chấm");
    expect(codeHint.mock.calls[1][0].hint_level).toBe(1);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("assignment_id thay cho lesson_content_id; mã trống thì không bấm được", async () => {
    const { unmount } = renderPanel({ sourceCode: "  " });
    expect((screen.getByRole("button", { name: /Gợi ý mức 1/ }) as HTMLButtonElement).disabled).toBe(true);
    unmount();
    codeHint.mockResolvedValue({ available: true, hint: "h", error_category: null, hint_level: 1 });
    renderPanel({ lessonContentId: undefined, assignmentId: "a1", lastSubmissionId: undefined });
    fireEvent.click(screen.getByRole("button", { name: /Gợi ý mức 1/ }));
    await waitFor(() => expect(codeHint).toHaveBeenCalledTimes(1));
    expect(codeHint.mock.calls[0][0]).toEqual({ assignment_id: "a1", language: "python", source_code: "print(1)", hint_level: 1 });
  });
});
