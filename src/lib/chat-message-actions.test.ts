import { describe, expect, it } from "vitest";
import type { Message } from "@/services/conversation.service";
import {
  CHAT_REACTION_EMOJIS,
  hasAnyMessageAction,
  hasReacted,
  messageActionFlags,
  replyPreviewOf,
  replyQuoteOf,
} from "./chat-message-actions";

const base: Message = {
  id: "m1",
  conversation_id: "c1",
  sender_id: "u1",
  sender_name: "lan",
  type: "TEXT",
  content: "xin chào",
  status: "SENT",
  is_edited: false,
  is_pinned: false,
  created_at: "2026-10-01T10:00:00Z",
};

describe("messageActionFlags — ai được làm gì với tin nào", () => {
  it("tin của mình: sửa + xoá + trả lời + cảm xúc + ghim", () => {
    expect(messageActionFlags(base, true)).toEqual({
      canEdit: true,
      canDelete: true,
      canReply: true,
      canReact: true,
      canPin: true,
    });
  });

  it("tin của người khác: KHÔNG sửa, KHÔNG xoá; vẫn trả lời, cảm xúc, ghim", () => {
    expect(messageActionFlags(base, false)).toEqual({
      canEdit: false,
      canDelete: false,
      canReply: true,
      canReact: true,
      canPin: true,
    });
  });

  it("tin của mình nhưng chỉ có tệp (không chữ) hoặc không phải tin chữ: xoá được, không sửa được", () => {
    expect(messageActionFlags({ type: "TEXT", content: "  " }, true)).toMatchObject({ canEdit: false, canDelete: true });
    expect(messageActionFlags({ type: "IMAGE", content: "chú thích" }, true)).toMatchObject({
      canEdit: false,
      canDelete: true,
    });
  });

  it("DM đang bị chặn: ẩn mọi thao tác (server trả 403 cho gửi, cảm xúc, sửa, xoá, ghim)", () => {
    const flags = messageActionFlags(base, true, true);
    expect(flags).toEqual({ canEdit: false, canDelete: false, canReply: false, canReact: false, canPin: false });
    expect(hasAnyMessageAction(flags)).toBe(false);
  });

  it("hasAnyMessageAction: có ít nhất một thao tác thì hiện nút menu", () => {
    expect(hasAnyMessageAction(messageActionFlags(base, false))).toBe(true);
    expect(
      hasAnyMessageAction({ canEdit: false, canDelete: false, canReply: false, canReact: false, canPin: false })
    ).toBe(false);
  });
});

describe("cảm xúc", () => {
  it("bộ emoji cố định, không trùng, mỗi cái ngắn hơn giới hạn 20 ký tự của backend", () => {
    expect(new Set(CHAT_REACTION_EMOJIS).size).toBe(CHAT_REACTION_EMOJIS.length);
    expect(CHAT_REACTION_EMOJIS.every((e) => e.length <= 20)).toBe(true);
  });

  it("hasReacted theo user id, user rỗng không bao giờ khớp", () => {
    const reaction = { emoji: "👍", count: 2, users: ["u1", "u2"] };
    expect(hasReacted(reaction, "u1")).toBe(true);
    expect(hasReacted(reaction, "u3")).toBe(false);
    expect(hasReacted(reaction, "")).toBe(false);
  });
});

describe("đoạn trích trả lời", () => {
  it("replyPreviewOf: tên người gửi ưu tiên họ tên, nội dung cắt gọn", () => {
    const p = replyPreviewOf({ ...base, sender_full_name: "Lan Anh", content: "a".repeat(200) });
    expect(p.messageId).toBe("m1");
    expect(p.senderName).toBe("Lan Anh");
    expect(p.snippet.length).toBe(81);
    expect(p.snippet.endsWith("…")).toBe(true);
  });

  it("tin chỉ có tệp: đoạn trích là nhãn tệp đính kèm, không để trống", () => {
    const p = replyPreviewOf({
      ...base,
      content: undefined,
      attachments: [{ id: "a1", file_name: "a.png", file_url: "https://x/a.png" }],
    });
    expect(p.snippet).toBe("[Tệp đính kèm]");
  });

  it("replyQuoteOf lấy từ reply_to của server, rơi về sender_name rồi 'Học viên'", () => {
    expect(replyQuoteOf({ id: "m0", sender_name: "lan", content: "tin gốc", type: "TEXT" })).toEqual({
      messageId: "m0",
      senderName: "lan",
      snippet: "tin gốc",
    });
    expect(replyQuoteOf({ id: "m0", sender_name: " ", content: "x", type: "TEXT" }).senderName).toBe("Học viên");
  });
});
