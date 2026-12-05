/**
 * Khoá `messages(convId)` có phần tử cuối `undefined` nên KHÔNG khớp khoá đã có số trang (`messages(convId, 1)`):
 * invalidate bằng nó từng là no-op. Các invalidate phải dùng tiền tố `messagesOf(convId)`.
 */
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createTestQueryClient, createWrapper } from "@/test-utils/query-wrapper";
import { conversationService, type Message } from "@/services/conversation.service";
import { conversationKeys, useMessages, useSendMessage } from "./use-conversations";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const message: Message = {
  id: "m1",
  conversation_id: "c1",
  sender_id: "u1",
  sender_name: "Lan",
  type: "TEXT",
  content: "xin chào",
  status: "SENT",
  is_edited: false,
  is_pinned: false,
  created_at: "2026-10-01T10:00:00Z",
};

describe("conversationKeys.messagesOf", () => {
  it("khớp trang 1 đã cache của đúng hội thoại, không khớp hội thoại khác", () => {
    const client = createTestQueryClient();
    client.setQueryData(conversationKeys.messages("c1", 1), { messages: [], total_count: 0 });
    client.setQueryData(conversationKeys.messages("c2", 1), { messages: [], total_count: 0 });

    expect(client.getQueryCache().findAll({ queryKey: conversationKeys.messagesOf("c1") })).toHaveLength(1);
    // Khoá cũ không khớp: đây chính là lỗi no-op trước khi sửa.
    expect(client.getQueryCache().findAll({ queryKey: conversationKeys.messages("c1") })).toHaveLength(0);
  });
});

describe("invalidate tin nhắn tải lại truy vấn trang 1 đang hiển thị", () => {
  it("gửi tin xong thì tải lại danh sách tin", async () => {
    const getMessages = vi
      .spyOn(conversationService, "getMessages")
      .mockResolvedValue({ messages: [message], total_count: 1 });
    vi.spyOn(conversationService, "sendMessage").mockResolvedValue(message);
    const client = createTestQueryClient();
    const wrapper = createWrapper(client);

    const list = renderHook(() => useMessages("c1", { page: 1, limit: 100 }), { wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    expect(getMessages).toHaveBeenCalledTimes(1);

    const send = renderHook(() => useSendMessage("c1"), { wrapper });
    send.result.current.mutate({ content: "xin chào" });

    await waitFor(() => expect(getMessages).toHaveBeenCalledTimes(2));
  });

  it("invalidate bằng messagesOf (đường tải lại khi nối lại WebSocket / tệp hết hạn) đánh dấu cũ truy vấn trang 1", async () => {
    vi.spyOn(conversationService, "getMessages").mockResolvedValue({ messages: [message], total_count: 1 });
    const client = createTestQueryClient();
    const list = renderHook(() => useMessages("c1", { page: 1, limit: 100 }), { wrapper: createWrapper(client) });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    await client.invalidateQueries({ queryKey: conversationKeys.messagesOf("c1") });

    expect(conversationService.getMessages).toHaveBeenCalledTimes(2);
  });
});
