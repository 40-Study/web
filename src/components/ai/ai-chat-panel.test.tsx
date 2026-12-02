import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stream = vi.hoisted(() => vi.fn());
const chat = vi.hoisted(() => vi.fn());
const health = vi.hoisted(() => vi.fn());

vi.mock("./chat-stream-client", async (orig) => ({
  ...(await orig<typeof import("./chat-stream-client")>()),
  streamChat: stream,
}));
vi.mock("@/services/ai.service", async (orig) => ({
  ...(await orig<typeof import("@/services/ai.service")>()),
  aiService: { chat, health },
}));

import { AiUnavailableError } from "@/services/ai.service";
import { useAuthStore } from "@/stores/auth.store";
import { AiChatPanel } from "./ai-chat-panel";
import { StreamNotSupportedError } from "./chat-stream-client";
import { chatStorageKey } from "./chat-storage";

function renderPanel() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AiChatPanel />
    </QueryClientProvider>
  );
}

const input = () => screen.getByLabelText("Câu hỏi cho trợ lý AI") as HTMLTextAreaElement;
const sendText = (text: string) => {
  fireEvent.change(input(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: /Gửi/ }));
};

beforeEach(() => {
  localStorage.clear();
  stream.mockReset();
  chat.mockReset();
  health.mockReset().mockResolvedValue({ healthy: true, models_status: {} });
  useAuthStore.setState({ user: { id: "u1" } as never });
});
afterEach(() => useAuthStore.setState({ user: null }));

describe("AiChatPanel", () => {
  it("stream từng chunk vào câu trả lời, lưu session_id và tin nhắn theo người dùng", async () => {
    stream.mockImplementation(async (_input: unknown, onChunk: (s: string) => void) => {
      onChunk("Vòng lặp ");
      onChunk("`for`");
      return { outcome: "completed" };
    });
    renderPanel();
    sendText("for là gì?");
    await screen.findByText("for");
    expect(screen.getByText("for là gì?")).toBeTruthy();
    const sent = stream.mock.calls[0][0] as { session_id: string; message: string };
    expect(sent.message).toBe("for là gì?");
    expect(sent.session_id).toBeTruthy();
    const stored = JSON.parse(localStorage.getItem(chatStorageKey("u1"))!);
    expect(stored.sessionId).toBe(sent.session_id);
    expect(stored.messages).toHaveLength(2);
    expect(input().value).toBe("");
  });

  it("AI 503: tin trả lời báo tạm không khả dụng + thử lại gửi lại đúng câu hỏi, cùng session", async () => {
    stream.mockRejectedValueOnce(new AiUnavailableError());
    renderPanel();
    sendText("xin chào");
    await screen.findByRole("button", { name: "Thử lại" });
    expect(screen.getAllByText(/Trợ lý AI tạm không khả dụng/).length).toBeGreaterThan(0);

    stream.mockImplementationOnce(async (_i: unknown, onChunk: (s: string) => void) => {
      onChunk("Chào bạn");
      return { outcome: "completed" };
    });
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await screen.findByText("Chào bạn");
    expect(stream.mock.calls[1][0]).toEqual(stream.mock.calls[0][0]);
  });

  it("backend trả session_id khác (header/event cuối) -> lưu và gửi lại ở lượt sau", async () => {
    stream.mockImplementation(async (_i: unknown, onChunk: (s: string) => void) => {
      onChunk("ok");
      return { outcome: "completed", sessionId: "srv-7" };
    });
    renderPanel();
    sendText("một");
    await screen.findByText("ok");
    await waitFor(() => expect(JSON.parse(localStorage.getItem(chatStorageKey("u1"))!).sessionId).toBe("srv-7"));
    sendText("hai");
    await waitFor(() => expect(stream).toHaveBeenCalledTimes(2));
    expect(stream.mock.calls[1][0]).toEqual({ session_id: "srv-7", message: "hai" });
  });

  it("stream không hỗ trợ -> rơi về POST /ai/chat, lưu data.session_id và gửi lại ở lượt sau", async () => {
    stream.mockRejectedValue(new StreamNotSupportedError());
    chat.mockResolvedValue({ session_id: "srv", response: "Trả lời đầy đủ", tokens_used: 3 });
    renderPanel();
    sendText("hỏi");
    await screen.findByText("Trả lời đầy đủ");
    expect(chat).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(JSON.parse(localStorage.getItem(chatStorageKey("u1"))!).sessionId).toBe("srv"));
    sendText("hỏi tiếp");
    await waitFor(() => expect(chat).toHaveBeenCalledTimes(2));
    expect(stream.mock.calls[1][0]).toEqual({ session_id: "srv", message: "hỏi tiếp" });
    expect(chat.mock.calls[1][0]).toEqual({ session_id: "srv", message: "hỏi tiếp" });
  });

  it("nút Dừng huỷ luồng, câu trả lời ghi 'Đã dừng'", async () => {
    stream.mockImplementation(
      (_i: unknown, onChunk: (s: string) => void, signal: AbortSignal) =>
        new Promise((resolve) => {
          onChunk("Đang viết");
          signal.addEventListener("abort", () => resolve({ outcome: "aborted" }));
        })
    );
    renderPanel();
    sendText("viết dài");
    await screen.findByText("Đang viết");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Dừng/ })));
    await screen.findByText(/Đã dừng tạo câu trả lời/);
    await waitFor(() => expect(screen.getByRole("button", { name: /Gửi/ })).toBeTruthy());
  });

  it("health healthy:false -> banner tạm không khả dụng, mục chat vẫn dùng được", async () => {
    health.mockResolvedValue({ healthy: false, models_status: {} });
    renderPanel();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/Trợ lý AI tạm không khả dụng/);
    expect(input().disabled).toBe(false);
  });

  it("hiển thị tiến trình suy nghĩ kiểu AIZ realtime rồi thu gọn khi có câu trả lời và bấm mở xem lại được", async () => {
    stream.mockImplementation(
      async (
        _i: unknown,
        onChunk: (s: string) => void,
        _signal: AbortSignal,
        onThinking?: (ev: { id: string; kind: string; phase?: string; status: string; title: string; tool?: string; call_id?: string; latency_ms?: number }) => void
      ) => {
        onThinking?.({ id: "think-1", kind: "thinking", phase: "context", status: "running", title: "Chuẩn bị ngữ cảnh" });
        onThinking?.({ id: "tool:c1", kind: "tool", phase: "tool", status: "running", title: "Giao cho Trợ giảng lập trình", tool: "tutor_agent", call_id: "c1" });
        onThinking?.({ id: "tool:c1", kind: "tool", phase: "tool", status: "completed", title: "Giao cho Trợ giảng lập trình", tool: "tutor_agent", call_id: "c1", latency_ms: 180 });
        onChunk("Câu trả lời hoàn chỉnh.");
        return { outcome: "completed" };
      }
    );
    renderPanel();
    sendText("giúp em hiểu vòng lặp");
    await screen.findByText("Câu trả lời hoàn chỉnh.");

    const toggle = screen.getByTestId("ai-thinking-process").querySelector("button")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toMatch(/2 bước · 1 công cụ/);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Chuẩn bị ngữ cảnh")).toBeTruthy();
    expect(screen.getByText("Giao cho Trợ giảng lập trình")).toBeTruthy();

    const stored = JSON.parse(localStorage.getItem(chatStorageKey("u1"))!);
    expect(stored.messages[1].thinkingSteps).toHaveLength(2);
  });

  it("danh sách hội thoại không dùng aria-live; thông báo chỉ xuất hiện khi trả lời xong", async () => {
    let finish!: () => void;
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    stream.mockImplementation(async (_input: unknown, onChunk: (s: string) => void) => {
      onChunk("Đang trả lời");
      await gate;
      return { outcome: "completed" };
    });
    renderPanel();
    sendText("Xin chào");
    const list = await screen.findByRole("list", { name: "Cuộc trò chuyện" });
    expect(list.hasAttribute("aria-live")).toBe(false);
    await waitFor(() => expect(list.getAttribute("aria-busy")).toBe("true"));
    const status = document.querySelector<HTMLElement>("[role=\"status\"].sr-only")!;
    expect(status).not.toBeNull();
    expect(status.textContent).toBe("");

    act(() => finish());
    await waitFor(() => expect(status.textContent).toBe("Trợ lý AI đã trả lời."));
    expect(list.getAttribute("aria-busy")).toBe("false");
  });
});
