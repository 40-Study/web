import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const stream = vi.hoisted(() => vi.fn());
const getChildren = vi.hoisted(() => vi.fn());
const createDirect = vi.hoisted(() => vi.fn());
const sendMessage = vi.hoisted(() => vi.fn());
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

vi.mock("@/services/auth.service", () => ({ authService: { getChildren } }));
vi.mock("@/services/conversation.service", () => ({ conversationService: { createDirect, sendMessage } }));

import { AiUnavailableError } from "@/services/ai.service";
import { useAuthStore } from "@/stores/auth.store";
import { AiChatPanel } from "./ai-chat-panel";
import { StreamNotSupportedError } from "./chat-stream-client";
import { chatStorageKey } from "./chat-storage";

function renderPanel(props: Parameters<typeof AiChatPanel>[0] = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AiChatPanel {...props} />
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
  getChildren.mockReset();
  createDirect.mockReset();
  sendMessage.mockReset();
  useAuthStore.setState({ user: { id: "u1" } as never, activeRole: "STUDENT" });
});
afterEach(() => useAuthStore.setState({ user: null, activeRole: null }));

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

  it("gửi kèm các lượt đã hoàn tất làm history (không gồm câu đang hỏi) để AI khôi phục khi mất lịch sử phiên", async () => {
    stream.mockImplementation(async (_input: unknown, onChunk: (s: string) => void) => {
      onChunk("Trả lời");
      return { outcome: "completed" };
    });
    renderPanel();
    sendText("câu một");
    await screen.findByText("Trả lời");
    await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
    expect((stream.mock.calls[0][0] as { history?: unknown }).history).toBeUndefined();
    await waitFor(() => expect((screen.getByRole("button", { name: /Gửi/ }) as HTMLButtonElement).disabled).toBe(true));
    sendText("câu hai");
    await waitFor(() => expect(stream).toHaveBeenCalledTimes(2));
    expect((stream.mock.calls[1][0] as { history: unknown }).history).toEqual([
      { role: "user", content: "câu một" },
      { role: "assistant", content: "Trả lời" },
    ]);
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
    expect(stream.mock.calls[1][0]).toEqual({
      session_id: "srv-7",
      message: "hai",
      history: [
        { role: "user", content: "một" },
        { role: "assistant", content: "ok" },
      ],
    });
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
    const history = [
      { role: "user", content: "hỏi" },
      { role: "assistant", content: "Trả lời đầy đủ" },
    ];
    expect(stream.mock.calls[1][0]).toEqual({ session_id: "srv", message: "hỏi tiếp", history });
    expect(chat.mock.calls[1][0]).toEqual({ session_id: "srv", message: "hỏi tiếp", history });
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

  describe("ngữ cảnh trang + đính kèm + thẻ hành động", () => {
    const lessonPage = { kind: "lesson" as const, id: "l1", path: "/learn/py/l1" };
    const done = async () => ({ outcome: "completed" as const });

    it("gửi page theo route và hiện chip Đang xem; gỡ chip thì không gửi page nữa", async () => {
      stream.mockImplementation(done);
      renderPanel({ variant: "drawer", page: lessonPage, pageTitle: "Vòng lặp for | ForteX" });
      expect(screen.getByText("Đang xem: Vòng lặp for")).toBeTruthy();
      sendText("giải thích bài này");
      await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
      expect(stream.mock.calls[0][0]).toMatchObject({ message: "giải thích bài này", page: lessonPage });
      expect(stream.mock.calls[0][0]).not.toHaveProperty("attachments");

      await waitFor(() => expect(screen.getByRole("button", { name: /Gửi/ })).toBeTruthy());
      fireEvent.click(screen.getByRole("button", { name: "Không gửi trang đang xem" }));
      expect(screen.queryByText(/Đang xem:/)).toBeNull();
      sendText("câu khác");
      await waitFor(() => expect(stream).toHaveBeenCalledTimes(2));
      expect(stream.mock.calls[1][0]).not.toHaveProperty("page");
    });

    it("trang /ai-chat (không truyền page) giữ nguyên body cũ: không có page, không có attachments", async () => {
      stream.mockImplementation(done);
      renderPanel();
      sendText("xin chào");
      await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
      expect(Object.keys(stream.mock.calls[0][0] as object).sort()).toEqual(["message", "session_id"]);
    });

    it("phụ huynh đính kèm con từ API sẵn có: gửi attachments {kind,id}, chip gỡ được, lưu theo đúng người dùng", async () => {
      useAuthStore.setState({ user: { id: "parent-1" } as never, activeRole: "PARENT" });
      getChildren.mockResolvedValue({
        children: [
          { id: "kid-1", username: "an", full_name: "Bé An", relationship: "parent" },
          { id: "kid-2", username: "binh", relationship: "parent" },
        ],
      });
      stream.mockImplementation(done);
      renderPanel();
      fireEvent.click(screen.getByRole("button", { name: "Đính kèm" }));
      fireEvent.click(await screen.findByRole("button", { name: "Bé An" }));
      fireEvent.click(screen.getByRole("button", { name: "binh" }));
      expect(screen.getByText("Con: Bé An")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Gỡ đính kèm binh" }));
      expect(screen.queryByText("Con: binh")).toBeNull();

      sendText("tuần này con học thế nào?");
      await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
      expect((stream.mock.calls[0][0] as { attachments: unknown }).attachments).toEqual([{ kind: "child", id: "kid-1" }]);

      const mine = JSON.parse(localStorage.getItem(chatStorageKey("parent-1"))!);
      expect(mine.messages[0].attachments).toEqual([{ kind: "child", id: "kid-1", title: "Bé An" }]);
      // Bộ nhớ của người dùng khác trên cùng trình duyệt không nhận gì.
      expect(localStorage.getItem(chatStorageKey("u1"))).toBeNull();
      expect(Object.keys(localStorage).filter((k) => k.startsWith("fortex:ai-chat:"))).toEqual([
        chatStorageKey("parent-1"),
      ]);
    });

    it("đổi tài khoản: mục đính kèm đang chọn của người trước bị xoá", async () => {
      useAuthStore.setState({ user: { id: "parent-1" } as never, activeRole: "PARENT" });
      getChildren.mockResolvedValue({ children: [{ id: "kid-1", username: "an", full_name: "Bé An", relationship: "parent" }] });
      renderPanel();
      fireEvent.click(screen.getByRole("button", { name: "Đính kèm" }));
      fireEvent.click(await screen.findByRole("button", { name: "Bé An" }));
      expect(screen.getByText("Con: Bé An")).toBeTruthy();
      act(() => useAuthStore.setState({ user: { id: "parent-2" } as never }));
      await waitFor(() => expect(screen.queryByText("Con: Bé An")).toBeNull());
    });

    it("câu gợi ý mở đầu theo vai trò: phụ huynh hỏi về con, giáo viên hỏi về lớp/lịch dạy, học viên giữ như cũ", () => {
      const first = renderPanel();
      expect(screen.getByRole("button", { name: "Đệ quy là gì và khi nào nên dùng?" })).toBeTruthy();
      first.unmount();

      useAuthStore.setState({ activeRole: "PARENT" });
      const parent = renderPanel();
      for (const text of ["Lịch học tuần này của con thế nào?", "Gần đây con học những gì?", "Điểm số của con dạo này ra sao?", "Gợi ý khoá học phù hợp cho con"]) {
        expect(screen.getByRole("button", { name: text })).toBeTruthy();
      }
      expect(screen.queryByRole("button", { name: "Đệ quy là gì và khi nào nên dùng?" })).toBeNull();
      parent.unmount();

      useAuthStore.setState({ activeRole: "TEACHER" });
      renderPanel();
      expect(screen.getByRole("button", { name: "Lịch dạy tuần này của tôi" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Lớp nào đang cần chú ý?" })).toBeTruthy();
    });

    it("vai trò không có dữ liệu riêng (quản trị) không có nút Đính kèm", () => {
      useAuthStore.setState({ activeRole: "SYSTEM_ADMIN" });
      renderPanel();
      expect(screen.queryByRole("button", { name: "Đính kèm" })).toBeNull();
    });

    it("thẻ hành động từ event cuối: hiện thẻ, KHÔNG tự gửi; xác nhận mới gọi API và trạng thái được lưu", async () => {
      createDirect.mockResolvedValue({ id: "conv-9" });
      sendMessage.mockResolvedValue({ id: "m1" });
      stream.mockImplementation(async (_input: unknown, onChunk: (s: string) => void) => {
        onChunk("Em đã soạn sẵn tin nhắn.");
        return {
          outcome: "completed",
          actions: [{ kind: "message_teacher", target_id: "t1", label: "Nhắn cô Lan", text: "Chào cô ạ" }],
        };
      });
      renderPanel();
      sendText("nhắn cô giúp em");
      const confirm = await screen.findByRole("button", { name: "Xác nhận gửi" });
      expect(createDirect).not.toHaveBeenCalled();
      expect(sendMessage).not.toHaveBeenCalled();

      fireEvent.click(confirm);
      await screen.findByText(/Đã gửi tin nhắn · Nhắn cô Lan/);
      expect(createDirect).toHaveBeenCalledWith("t1");
      expect(sendMessage).toHaveBeenCalledWith("conv-9", { content: "Chào cô ạ" });
      const stored = JSON.parse(localStorage.getItem(chatStorageKey("u1"))!);
      expect(stored.messages[1].actionStatuses).toEqual(["sent"]);
    });

    const proposeMessage = () =>
      stream.mockImplementation(async (_input: unknown, onChunk: (s: string) => void) => {
        onChunk("Em đã soạn sẵn tin nhắn.");
        return {
          outcome: "completed",
          actions: [{ kind: "message_teacher", target_id: "t1", label: "Nhắn cô Lan", text: "Chào cô ạ" }],
        };
      });
    const storedStatuses = () => JSON.parse(localStorage.getItem(chatStorageKey("u1"))!).messages[1].actionStatuses;

    it("tải lại trang giữa lúc gửi: 'sending' đã nằm trong bộ nhớ trước khi API trả về, mở lại không còn nút gửi", async () => {
      createDirect.mockReturnValue(new Promise(() => {})); // không bao giờ trả về
      proposeMessage();
      const first = renderPanel();
      sendText("nhắn cô giúp em");
      fireEvent.click(await screen.findByRole("button", { name: "Xác nhận gửi" }));
      // Đồng bộ: ngay sau cú bấm, chưa chờ gì.
      expect(storedStatuses()).toEqual(["sending"]);
      expect(createDirect).toHaveBeenCalledTimes(1);

      first.unmount(); // "tải lại trang"
      renderPanel();
      await screen.findByText(/Có thể đã gửi — kiểm tra cuộc trò chuyện/);
      expect(screen.queryByRole("button", { name: "Xác nhận gửi" })).toBeNull();
      expect(createDirect).toHaveBeenCalledTimes(1);
      expect(sendMessage).not.toHaveBeenCalled();
    });

    it("đóng khung chat giữa lúc gửi: yêu cầu vẫn chạy xong và 'sent' được ghi, mở lại thấy đã gửi", async () => {
      let release!: (v: { id: string }) => void;
      createDirect.mockReturnValue(new Promise((resolve) => (release = resolve)));
      sendMessage.mockResolvedValue({ id: "m1" });
      proposeMessage();
      const first = renderPanel();
      sendText("nhắn cô giúp em");
      fireEvent.click(await screen.findByRole("button", { name: "Xác nhận gửi" }));
      first.unmount();
      expect(storedStatuses()).toEqual(["sending"]);

      await act(async () => {
        release({ id: "conv-9" });
        await Promise.resolve();
      });
      await waitFor(() => expect(storedStatuses()).toEqual(["sent"]));
      expect(sendMessage).toHaveBeenCalledTimes(1);

      renderPanel();
      await screen.findByText(/Đã gửi tin nhắn · Nhắn cô Lan/);
      expect(screen.queryByRole("button", { name: "Xác nhận gửi" })).toBeNull();
    });

    it("tab khác đã gửi thẻ này (sự kiện storage): tab này hết nút gửi; bấm khi tab khác đang gửi cũng không gửi", async () => {
      proposeMessage();
      renderPanel();
      sendText("nhắn cô giúp em");
      const confirm = await screen.findByRole("button", { name: "Xác nhận gửi" });

      // Tab khác ghi "sending" nhưng sự kiện storage chưa tới: cú bấm ở tab này phải đọc lại bộ nhớ và dừng.
      const key = chatStorageKey("u1");
      const other = JSON.parse(localStorage.getItem(key)!);
      other.messages[1].actionStatuses = ["sending"];
      localStorage.setItem(key, JSON.stringify(other));
      fireEvent.click(confirm);
      expect(createDirect).not.toHaveBeenCalled();
      await screen.findByText(/Có thể đã gửi — kiểm tra cuộc trò chuyện/);

      other.messages[1].actionStatuses = ["sent"];
      const newValue = JSON.stringify(other);
      localStorage.setItem(key, newValue);
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
      });
      await screen.findByText(/Đã gửi tin nhắn · Nhắn cô Lan/);
      expect(createDirect).not.toHaveBeenCalled();
    });

    it("đổi vai trò: mục đính kèm của vai trò cũ bị xoá", async () => {
      useAuthStore.setState({ user: { id: "parent-1" } as never, activeRole: "PARENT" });
      getChildren.mockResolvedValue({ children: [{ id: "kid-1", username: "an", full_name: "Bé An", relationship: "parent" }] });
      renderPanel();
      fireEvent.click(screen.getByRole("button", { name: "Đính kèm" }));
      fireEvent.click(await screen.findByRole("button", { name: "Bé An" }));
      expect(screen.getByText("Con: Bé An")).toBeTruthy();
      act(() => useAuthStore.setState({ activeRole: "SYSTEM_ADMIN" }));
      await waitFor(() => expect(screen.queryByText("Con: Bé An")).toBeNull());
    });

    it("đường dự phòng POST /ai/chat cũng nhận page/attachments và trả actions", async () => {
      stream.mockRejectedValue(new StreamNotSupportedError());
      chat.mockResolvedValue({
        session_id: "s",
        response: "Mời bạn mở khoá học.",
        tokens_used: 1,
        actions: [{ kind: "open_course", target_id: "c1", label: "Mở khoá Python", href: "/courses/python" }],
      });
      renderPanel({ variant: "drawer", page: lessonPage });
      sendText("gợi ý khoá học");
      const link = await screen.findByRole("link", { name: "Mở khoá Python" });
      expect(link.getAttribute("href")).toBe("/courses/python");
      expect(chat.mock.calls[0][0]).toMatchObject({ page: lessonPage });
    });
  });
});
