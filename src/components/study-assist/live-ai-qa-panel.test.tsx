import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const statusMock = vi.hoisted(() => vi.fn());
const streamStudyAskMock = vi.hoisted(() => vi.fn());

vi.mock("@/services/study-assist.service", async (orig) => ({
  ...(await orig<typeof import("@/services/study-assist.service")>()),
  studyAssistService: { status: statusMock },
  streamStudyAsk: streamStudyAskMock,
}));

import { useAuthStore } from "@/stores/auth.store";
import { LiveAiQaPanel } from "./live-ai-qa-panel";

beforeEach(() => {
  localStorage.clear();
  statusMock.mockReset();
  streamStudyAskMock.mockReset();
  useAuthStore.setState({ user: { id: "u-live-1" } as never });
});

afterEach(() => {
  useAuthStore.setState({ user: null });
});

describe("LiveAiQaPanel", () => {
  it("hiển thị số đoạn lời giảng live và stream câu trả lời bám sát kèm thinking timeline kiểu AIZ", async () => {
    statusMock.mockResolvedValue({
      pool: { summary: ["Điều kiện dừng giúp tránh đệ quy vô hạn"], is_teachable: true, count: 3, created_at: "2026-12-03T00:00:00Z" },
      ticket: null,
      server_time: "2026-12-03T00:00:00Z",
      context: { segment_count: 4, has_materials: true, last_end: 150 },
    });
    streamStudyAskMock.mockImplementation(
      async (
        _input: unknown,
        onChunk: (text: string) => void,
        _signal: AbortSignal,
        onThinking?: (ev: { id: string; kind: string; phase?: string; status: string; title: string; detail?: string }) => void
      ) => {
        onThinking?.({
          id: "live-ctx-load",
          kind: "thinking",
          phase: "context",
          status: "completed",
          title: "Đọc nội dung bài giảng live của giáo viên",
          detail: "Đã trích 4/4 đoạn lời giảng live (tới mốc 02:30)",
        });
        onChunk("Ở mốc `[01:30]`, thầy giải thích thiếu base case sẽ gây RecursionError.");
        return { outcome: "completed", sessionId: "live-chat-1" };
      }
    );

    render(<LiveAiQaPanel scope={{ session_id: "sess-1" }} />);

    await screen.findByText(/Bám sát 4 đoạn lời giảng \(đến 02:30\)/);
    expect(screen.getByText("+ Học liệu")).toBeTruthy();
    expect(screen.getByText("Điều kiện dừng giúp tránh đệ quy vô hạn")).toBeTruthy();

    const textarea = screen.getByLabelText("Câu hỏi về bài giảng live");
    fireEvent.change(textarea, { target: { value: "Vì sao bị RecursionError?" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi câu hỏi live" }));

    await screen.findByText(/base case sẽ gây RecursionError/);
    expect(screen.getByText("[01:30]")).toBeTruthy();
    expect(streamStudyAskMock).toHaveBeenCalledWith(
      expect.objectContaining({ session_id: "sess-1", question: "Vì sao bị RecursionError?" }),
      expect.any(Function),
      expect.any(AbortSignal),
      expect.any(Function)
    );

    const toggle = screen.getByTestId("ai-thinking-process").querySelector("button")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByText("Đọc nội dung bài giảng live của giáo viên")).toBeTruthy();
  });

  it("hiện trạng thái chờ khi giáo viên chưa bật chép lời live", async () => {
    statusMock.mockResolvedValue({
      pool: null,
      ticket: null,
      server_time: "2026-12-03T00:00:00Z",
      context: { segment_count: 0, has_materials: false, last_end: 0 },
    });

    render(<LiveAiQaPanel scope={{ session_id: "sess-empty" }} />);
    await waitFor(() =>
      expect(screen.getByText(/Chờ giáo viên bật chép lời/)).toBeTruthy()
    );
  });
});
