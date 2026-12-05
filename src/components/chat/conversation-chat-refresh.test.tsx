/**
 * Nối lại WebSocket và tệp đính kèm hết hạn phải tải lại danh sách tin trang 1 đang hiển thị
 * (trước đây invalidate bằng khoá không khớp nên không gọi lại API).
 */
import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import type { ConversationSocketHandlers } from "@/hooks/use-conversation-socket";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
const socket = vi.hoisted(() => ({ handlers: {} as ConversationSocketHandlers }));
vi.mock("@/hooks/use-conversation-socket", () => ({
  useConversationSocket: (_id: string, handlers: ConversationSocketHandlers) => {
    socket.handlers = handlers;
    return { status: "open" };
  },
}));

import { conversationService } from "@/services/conversation.service";
import { ConversationChat } from "./conversation-chat";

describe("ConversationChat — tải lại tin khi nối lại WebSocket", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.spyOn(conversationService, "markAsRead").mockResolvedValue({});
    vi.spyOn(conversationService, "getMessages").mockResolvedValue({
      messages: [
        {
          id: "m1",
          conversation_id: "c1",
          sender_id: "u-other",
          sender_name: "Lan",
          type: "TEXT",
          content: "tin đầu tiên",
          status: "SENT",
          is_edited: false,
          is_pinned: false,
          created_at: "2026-09-30T10:00:00Z",
        },
      ],
      total_count: 1,
    });
  });

  it("onReconnected nạp bù tin đã lỡ bằng một lần gọi lại API", async () => {
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin đầu tiên");
    expect(conversationService.getMessages).toHaveBeenCalledTimes(1);

    act(() => socket.handlers.onReconnected?.());

    await waitFor(() => expect(conversationService.getMessages).toHaveBeenCalledTimes(2));
  });
});
