/**
 * ConversationChat: trả lời (xem trước trong ô soạn + trích dẫn trên bong bóng đã gửi), sửa/xoá/cảm xúc/ghim gọi đúng
 * API và làm mới khung chat, menu hội thoại (ghim, tắt thông báo, tìm tin).
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import type { ConversationSocketHandlers } from "@/hooks/use-conversation-socket";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
const socket = vi.hoisted(() => ({ handlers: {} as ConversationSocketHandlers }));
vi.mock("@/hooks/use-conversation-socket", () => ({
  useConversationSocket: (_id: string, handlers: ConversationSocketHandlers) => {
    socket.handlers = handlers;
    return { status: "open" };
  },
}));

import { conversationService, type Conversation, type Message } from "@/services/conversation.service";
import { ConversationChat } from "./conversation-chat";

const msg = (id: string, content: string, sender = "u-other", extra: Partial<Message> = {}): Message => ({
  id,
  conversation_id: "c1",
  sender_id: sender,
  sender_name: sender === "me" ? "Tôi" : "Lan",
  type: "TEXT",
  content,
  status: "SENT",
  is_edited: false,
  is_pinned: false,
  created_at: "2026-09-30T10:00:00Z",
  ...extra,
});

const detail = (extra: Partial<Conversation> = {}): Conversation => ({
  id: "c1",
  type: "GROUP",
  message_count: 1,
  unread_count: 0,
  is_muted: false,
  is_pinned: false,
  participants: [],
  created_at: "",
  updated_at: "",
  ...extra,
});

const openMessageMenu = (id: string) => fireEvent.contextMenu(document.getElementById(`message-${id}`) as HTMLElement);
const menuItem = (name: RegExp | string) => screen.findByRole("menuitem", { name });
/** Mục menu hội thoại đã bấm được: chờ chi tiết hội thoại nạp xong (mục bị khoá tới lúc đó). */
const enabledMenuItem = async (name: RegExp | string) => {
  const el = await menuItem(name);
  await waitFor(() => expect(el.getAttribute("aria-disabled")).not.toBe("true"));
  return el;
};
const openChatMenu = () =>
  fireEvent.keyDown(screen.getByRole("button", { name: "Tuỳ chọn cuộc trò chuyện" }), { key: "Enter" });

beforeEach(() => {
  window.sessionStorage.clear();
  vi.spyOn(conversationService, "markAsRead").mockResolvedValue({});
  vi.spyOn(conversationService, "getMessages").mockResolvedValue({
    messages: [msg("m2", "tin của tôi", "me"), msg("m1", "tin gốc")],
    total_count: 2,
  });
});

describe("ConversationChat — trả lời tin", () => {
  it("Trả lời: ô soạn hiện đoạn trích; gửi kèm reply_to_id, xong thì bỏ đoạn trích và bong bóng mới có trích dẫn", async () => {
    const send = vi
      .spyOn(conversationService, "sendMessage")
      .mockResolvedValue(
        msg("m3", "đồng ý", "me", { reply_to: { id: "m1", sender_name: "Lan", content: "tin gốc", type: "TEXT" } })
      );
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openMessageMenu("m1");
    await userEvent.click(await menuItem("Trả lời"));
    const preview = await screen.findByTestId("composer-reply-preview");
    expect(preview.textContent).toContain("Đang trả lời Lan");
    expect(preview.textContent).toContain("tin gốc");

    const input = screen.getByLabelText("Nhập tin nhắn");
    fireEvent.change(input, { target: { value: "đồng ý" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(send).toHaveBeenCalledWith("c1", expect.objectContaining({ content: "đồng ý", reply_to_id: "m1" })));
    expect(screen.queryByTestId("composer-reply-preview")).toBeNull();
    expect((await screen.findByRole("button", { name: /Tin được trả lời của Lan/ })).textContent).toContain("tin gốc");
  });

  it("bỏ trả lời bằng nút X: gửi tin sau đó không có reply_to_id", async () => {
    const send = vi.spyOn(conversationService, "sendMessage").mockResolvedValue(msg("m3", "ok", "me"));
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openMessageMenu("m1");
    await userEvent.click(await menuItem("Trả lời"));
    await userEvent.click(await screen.findByRole("button", { name: "Bỏ trả lời" }));
    expect(screen.queryByTestId("composer-reply-preview")).toBeNull();

    const input = screen.getByLabelText("Nhập tin nhắn");
    fireEvent.change(input, { target: { value: "ok" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0][1].reply_to_id).toBeUndefined();
  });
});

describe("ConversationChat — thao tác trên tin", () => {
  it("tin của người khác không có sửa/xoá; tin của mình có", async () => {
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openMessageMenu("m1");
    await menuItem("Trả lời");
    expect(screen.queryByRole("menuitem", { name: "Sửa" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Xoá" })).toBeNull();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    openMessageMenu("m2");
    expect(await menuItem("Sửa")).toBeTruthy();
    expect(await menuItem("Xoá")).toBeTruthy();
  });

  it("Sửa: gọi PUT với nội dung mới và khung chat hiện ngay nội dung đã sửa, không cần tải lại", async () => {
    const edit = vi
      .spyOn(conversationService, "editMessage")
      .mockResolvedValue(msg("m2", "tin đã chỉnh", "me", { is_edited: true }));
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin của tôi");
    // Lượt tải lại sau khi sửa phải trả bản đã sửa (như server thật), nếu không sẽ ghi đè cache.
    vi.mocked(conversationService.getMessages).mockResolvedValue({
      messages: [msg("m2", "tin đã chỉnh", "me", { is_edited: true }), msg("m1", "tin gốc")],
      total_count: 2,
    });

    openMessageMenu("m2");
    await userEvent.click(await menuItem("Sửa"));
    const input = await screen.findByLabelText("Sửa tin nhắn");
    fireEvent.change(input, { target: { value: "tin đã chỉnh" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(edit).toHaveBeenCalledWith("c1", "m2", "tin đã chỉnh"));
    expect(await screen.findByText(/tin đã chỉnh/)).toBeTruthy();
    expect(screen.getByText("(đã sửa)")).toBeTruthy();
  });

  it("Xoá: xác nhận rồi gọi DELETE, tin biến mất khỏi khung chat", async () => {
    const del = vi.spyOn(conversationService, "deleteMessage").mockResolvedValue({});
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin của tôi");
    vi.mocked(conversationService.getMessages).mockResolvedValue({ messages: [msg("m1", "tin gốc")], total_count: 1 });

    openMessageMenu("m2");
    await userEvent.click(await menuItem("Xoá"));
    await userEvent.click(await screen.findByRole("button", { name: "Xoá" }));

    await waitFor(() => expect(del).toHaveBeenCalledWith("c1", "m2"));
    await waitFor(() => expect(screen.queryByText("tin của tôi")).toBeNull());
  });

  it("thả cảm xúc gọi POST rồi nạp lại tin; cảm xúc hiện dưới bong bóng", async () => {
    const add = vi.spyOn(conversationService, "addReaction").mockResolvedValue({});
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    vi.mocked(conversationService.getMessages).mockResolvedValue({
      messages: [msg("m2", "tin của tôi", "me"), msg("m1", "tin gốc", "u-other", { reactions: [{ emoji: "👍", count: 1, users: ["me"] }] })],
      total_count: 2,
    });
    openMessageMenu("m1");
    await userEvent.click(await menuItem("Thả cảm xúc 👍"));

    await waitFor(() => expect(add).toHaveBeenCalledWith("c1", "m1", "👍"));
    expect(await screen.findByRole("button", { name: "👍 1" })).toBeTruthy();

    const remove = vi.spyOn(conversationService, "removeReaction").mockResolvedValue({});
    await userEvent.click(screen.getByRole("button", { name: "👍 1" }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith("c1", "m1", "👍"));
  });

  it("Ghim tin gọi API ghim tin", async () => {
    const pin = vi.spyOn(conversationService, "pinMessage").mockResolvedValue({});
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openMessageMenu("m1");
    await userEvent.click(await menuItem("Ghim tin"));
    await waitFor(() => expect(pin).toHaveBeenCalledWith("c1", "m1"));
  });
});

describe("ConversationChat — cảm xúc của người khác (realtime)", () => {
  it("message_reaction tải lại danh sách tin để hiện cảm xúc mới", async () => {
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");
    expect(conversationService.getMessages).toHaveBeenCalledTimes(1);

    vi.mocked(conversationService.getMessages).mockResolvedValue({
      messages: [msg("m2", "tin của tôi", "me"), msg("m1", "tin gốc", "u-other", { reactions: [{ emoji: "😂", count: 1, users: ["u-other"] }] })],
      total_count: 2,
    });
    act(() => {
      socket.handlers.onReaction?.({ message_id: "m1", conversation_id: "c1", user_id: "u-other", emoji: "😂", action: "add" });
    });

    expect(await screen.findByRole("button", { name: "😂 1" })).toBeTruthy();
  });
});

describe("ConversationChat — menu hội thoại", () => {
  it("Ghim cuộc trò chuyện gọi pin; đã ghim thì mục đổi thành Bỏ ghim và gọi unpin", async () => {
    vi.spyOn(conversationService, "getById").mockResolvedValue(detail({ is_pinned: true }));
    const unpin = vi.spyOn(conversationService, "unpin").mockResolvedValue({});
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" isDirect />);
    await screen.findByText("tin gốc");

    expect(await screen.findByRole("img", { name: "Đã ghim" })).toBeTruthy();
    openChatMenu();
    fireEvent.click(await enabledMenuItem("Bỏ ghim cuộc trò chuyện"));
    await waitFor(() => expect(unpin).toHaveBeenCalledWith("c1"));
  });

  it("tắt thông báo gọi mute; đã tắt thì mục là Bật thông báo và gọi unmute", async () => {
    const getById = vi.spyOn(conversationService, "getById").mockResolvedValue(detail());
    // Server đổi cờ ngay khi nhận lệnh mute: lượt tải lại chi tiết sau đó phải thấy is_muted.
    const mute = vi.spyOn(conversationService, "mute").mockImplementation(async () => {
      getById.mockResolvedValue(detail({ is_muted: true }));
      return {};
    });
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" isDirect />);
    await screen.findByText("tin gốc");

    openChatMenu();
    fireEvent.click(await enabledMenuItem("Tắt thông báo"));
    await waitFor(() => expect(mute).toHaveBeenCalledWith("c1"));

    const unmute = vi.spyOn(conversationService, "unmute").mockResolvedValue({});
    expect(await screen.findByRole("img", { name: "Đã tắt thông báo" })).toBeTruthy();
    openChatMenu();
    fireEvent.click(await enabledMenuItem("Bật thông báo"));
    await waitFor(() => expect(unmute).toHaveBeenCalledWith("c1"));
  });

  it("chat nhóm: không hỏi chi tiết hội thoại cho tới khi mở menu", async () => {
    const getById = vi.spyOn(conversationService, "getById").mockResolvedValue(detail());
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");
    expect(getById).not.toHaveBeenCalled();

    openChatMenu();
    await menuItem("Ghim cuộc trò chuyện");
    await waitFor(() => expect(getById).toHaveBeenCalledWith("c1"));
  });

  it("chat nhóm: ghim và tắt thông báo bị khoá tới khi chi tiết hội thoại nạp xong", async () => {
    let resolveDetail: (c: Conversation) => void = () => {};
    vi.spyOn(conversationService, "getById").mockReturnValue(
      new Promise<Conversation>((resolve) => {
        resolveDetail = resolve;
      })
    );
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openChatMenu();
    expect((await menuItem("Ghim cuộc trò chuyện")).getAttribute("aria-disabled")).toBe("true");
    expect((await menuItem("Tắt thông báo")).getAttribute("aria-disabled")).toBe("true");

    await act(async () => resolveDetail(detail({ is_muted: true })));
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Bật thông báo" }).getAttribute("aria-disabled")).not.toBe("true"));
    expect(screen.getByRole("menuitem", { name: "Ghim cuộc trò chuyện" }).getAttribute("aria-disabled")).not.toBe("true");
  });

  it("Tìm tin nhắn: gõ từ khoá, liệt kê kết quả, bấm kết quả cuộn tới tin đã nạp", async () => {
    const search = vi
      .spyOn(conversationService, "searchMessages")
      .mockResolvedValue({ messages: [msg("m1", "tin gốc")], total_count: 1 });
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openChatMenu();
    fireEvent.click(await menuItem("Tìm tin nhắn"));
    fireEvent.change(await screen.findByLabelText("Tìm tin nhắn"), { target: { value: "gốc" } });

    await waitFor(() => expect(search).toHaveBeenCalledWith(expect.objectContaining({ q: "gốc", conversation_id: "c1" })));
    const results = await screen.findByRole("list", { name: "Kết quả tìm tin nhắn" });
    scroll.mockClear();
    fireEvent.click(results.querySelector("button") as HTMLElement);

    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
  });

  it("từ khoá không có kết quả: báo không tìm thấy", async () => {
    vi.spyOn(conversationService, "searchMessages").mockResolvedValue({ messages: [], total_count: 0 });
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText("tin gốc");

    openChatMenu();
    fireEvent.click(await menuItem("Tìm tin nhắn"));
    fireEvent.change(await screen.findByLabelText("Tìm tin nhắn"), { target: { value: "zzz" } });
    expect(await screen.findByText("Không tìm thấy tin nhắn nào.")).toBeTruthy();
  });
});
