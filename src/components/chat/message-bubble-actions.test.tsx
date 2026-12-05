/**
 * Menu thao tác trên bong bóng: ai thấy mục nào, trả lời, cảm xúc, ghim, sửa tại chỗ, trích dẫn tin được trả lời.
 * Mở menu bằng chuột phải (sự kiện contextmenu) cho ổn định trong jsdom; nút "..." chỉ kiểm tra có mặt.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Message } from "@/services/conversation.service";
import { MessageBubble, type MessageBubbleActions } from "./message-bubble";

const base: Message = {
  id: "m1",
  conversation_id: "c1",
  sender_id: "other",
  sender_name: "Lan",
  type: "TEXT",
  content: "xin chào",
  status: "SENT",
  is_edited: false,
  is_pinned: false,
  created_at: "2026-10-01T10:00:00Z",
};

function makeActions(overrides: Partial<MessageBubbleActions> = {}): MessageBubbleActions {
  return {
    currentUserId: "me",
    onReply: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onTogglePin: vi.fn(),
    onToggleReaction: vi.fn(),
    ...overrides,
  };
}

const openMenu = async (id = "message-m1") => {
  fireEvent.contextMenu(document.getElementById(id) as HTMLElement);
  await screen.findByRole("menu");
};
const item = (name: RegExp | string) => screen.queryByRole("menuitem", { name });

describe("MessageBubble — menu thao tác", () => {
  it("không truyền actions: không có nút menu, chuột phải không mở gì", () => {
    render(<MessageBubble message={base} isOwn={false} />);
    expect(screen.queryByRole("button", { name: "Tuỳ chọn tin nhắn" })).toBeNull();
    fireEvent.contextMenu(document.getElementById("message-m1") as HTMLElement);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("tin của người khác: có trả lời + ghim + cảm xúc, KHÔNG có sửa/xoá", async () => {
    render(<MessageBubble message={base} isOwn={false} actions={makeActions()} />);
    expect(screen.getByRole("button", { name: "Tuỳ chọn tin nhắn" })).toBeTruthy();
    await openMenu();

    expect(item("Trả lời")).toBeTruthy();
    expect(item(/Ghim tin/)).toBeTruthy();
    expect(item("Thả cảm xúc 👍")).toBeTruthy();
    expect(item("Sửa")).toBeNull();
    expect(item("Xoá")).toBeNull();
  });

  it("tin của mình: thêm sửa + xoá", async () => {
    render(<MessageBubble message={{ ...base, sender_id: "me" }} isOwn actions={makeActions()} />);
    await openMenu();
    expect(item("Sửa")).toBeTruthy();
    expect(item("Xoá")).toBeTruthy();
  });

  it("Trả lời gọi onReply với đúng tin", async () => {
    const actions = makeActions();
    render(<MessageBubble message={base} isOwn={false} actions={actions} />);
    await openMenu();
    await userEvent.click(item("Trả lời") as HTMLElement);
    expect(actions.onReply).toHaveBeenCalledWith(base);
  });

  it("tin đã ghim: mục đổi thành 'Bỏ ghim tin', bong bóng có nhãn 'Đã ghim'", async () => {
    const actions = makeActions();
    render(<MessageBubble message={{ ...base, is_pinned: true }} isOwn={false} actions={actions} />);
    expect(screen.getByText(/Đã ghim/)).toBeTruthy();
    await openMenu();
    await userEvent.click(item("Bỏ ghim tin") as HTMLElement);
    expect(actions.onTogglePin).toHaveBeenCalled();
  });

  it("thả cảm xúc: emoji chưa thả -> reacted=false; emoji mình đã thả -> reacted=true (gỡ)", async () => {
    const actions = makeActions();
    const message = { ...base, reactions: [{ emoji: "❤️", count: 1, users: ["me"] }] };
    render(<MessageBubble message={message} isOwn={false} actions={actions} />);
    await openMenu();

    await userEvent.click(item("Thả cảm xúc 👍") as HTMLElement);
    expect(actions.onToggleReaction).toHaveBeenLastCalledWith(message, "👍", false);

    await openMenu();
    await userEvent.click(item("Gỡ cảm xúc ❤️") as HTMLElement);
    expect(actions.onToggleReaction).toHaveBeenLastCalledWith(message, "❤️", true);
  });

  it("cảm xúc hiện dưới bong bóng kèm số lượt; bấm chip của mình thì gỡ", async () => {
    const actions = makeActions();
    const message = {
      ...base,
      reactions: [
        { emoji: "👍", count: 2, users: ["me", "u2"] },
        { emoji: "😂", count: 1, users: ["u3"] },
      ],
    };
    render(<MessageBubble message={message} isOwn={false} actions={actions} />);

    const mine = screen.getByRole("button", { name: "👍 2" });
    expect(mine.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "😂 1" }).getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(mine);
    expect(actions.onToggleReaction).toHaveBeenCalledWith(message, "👍", true);
  });

  it("DM bị chặn (readOnly): không có nút menu, chuột phải không mở gì", () => {
    render(
      <MessageBubble message={{ ...base, sender_id: "me" }} isOwn actions={makeActions({ readOnly: true })} />
    );
    expect(screen.queryByRole("button", { name: "Tuỳ chọn tin nhắn" })).toBeNull();
    fireEvent.contextMenu(document.getElementById("message-m1") as HTMLElement);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("sửa tại chỗ: Sửa -> ô nhập có nội dung cũ -> Enter gọi onEdit, done đóng ô sửa", async () => {
    const onEdit = vi.fn((_m: Message, _c: string, done: () => void) => done());
    render(<MessageBubble message={{ ...base, sender_id: "me" }} isOwn actions={makeActions({ onEdit })} />);
    await openMenu();
    await userEvent.click(item("Sửa") as HTMLElement);

    const input = (await screen.findByLabelText("Sửa tin nhắn")) as HTMLInputElement;
    expect(input.value).toBe("xin chào");
    fireEvent.change(input, { target: { value: "  chào bạn  " } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "m1" }), "chào bạn", expect.any(Function));
    await waitFor(() => expect(screen.queryByLabelText("Sửa tin nhắn")).toBeNull());
  });

  it("sửa: không đổi nội dung thì chỉ đóng ô sửa, không gọi API", async () => {
    const onEdit = vi.fn();
    render(<MessageBubble message={{ ...base, sender_id: "me" }} isOwn actions={makeActions({ onEdit })} />);
    await openMenu();
    await userEvent.click(item("Sửa") as HTMLElement);

    const input = await screen.findByLabelText("Sửa tin nhắn");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onEdit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText("Sửa tin nhắn")).toBeNull());
  });

  it("sửa: Esc huỷ, không gọi onEdit", async () => {
    const onEdit = vi.fn();
    render(<MessageBubble message={{ ...base, sender_id: "me" }} isOwn actions={makeActions({ onEdit })} />);
    await openMenu();
    await userEvent.click(item("Sửa") as HTMLElement);

    const input = await screen.findByLabelText("Sửa tin nhắn");
    fireEvent.change(input, { target: { value: "nội dung khác" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onEdit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText("Sửa tin nhắn")).toBeNull());
  });

  it("xoá hỏi xác nhận rồi mới gọi onDelete", async () => {
    const actions = makeActions();
    render(<MessageBubble message={{ ...base, sender_id: "me" }} isOwn actions={actions} />);
    await openMenu();
    await userEvent.click(item("Xoá") as HTMLElement);

    expect(actions.onDelete).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Xoá" }));
    expect(actions.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "m1" }));
  });
});

describe("MessageBubble — trích dẫn tin được trả lời", () => {
  const replied: Message = {
    ...base,
    id: "m2",
    sender_id: "me",
    content: "đồng ý",
    reply_to: { id: "m1", sender_id: "other", sender_name: "Lan", content: "xin chào", type: "TEXT" },
  };

  it("hiện tên người gửi + nội dung tin gốc phía trên nội dung trả lời", () => {
    render(<MessageBubble message={replied} isOwn />);
    expect(screen.getByRole("button", { name: "Tin được trả lời của Lan: xin chào" }).textContent).toContain("xin chào");
    expect(screen.getByText(/đồng ý/)).toBeTruthy();
  });

  it("bấm trích dẫn gọi onJumpToMessage với id tin gốc", async () => {
    const onJumpToMessage = vi.fn();
    render(<MessageBubble message={replied} isOwn actions={makeActions({ onJumpToMessage })} />);
    await userEvent.click(screen.getByRole("button", { name: /Tin được trả lời của Lan/ }));
    expect(onJumpToMessage).toHaveBeenCalledWith("m1");
  });
});
