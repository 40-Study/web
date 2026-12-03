import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_STORED, chatStorageKey, readChat, writeChat } from "./chat-storage";

const KEY = "fortex:ai-chat:u1";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("chat-storage — đọc an toàn", () => {
  it("JSON hỏng, sai kiểu, thiếu sessionId -> phiên mới rỗng, không ném lỗi", () => {
    for (const raw of ["{not json", "null", "42", '"x"', "[]", '{"sessionId":"","messages":[]}', '{"sessionId":"s","messages":"x"}']) {
      localStorage.setItem(KEY, raw);
      const chat = readChat(KEY);
      expect(chat.messages).toEqual([]);
      expect(chat.sessionId).toBeTruthy();
    }
  });

  it("bỏ tin sai dạng, tin đang stream khi đóng tab thành 'stopped'", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        sessionId: "s1",
        messages: [
          { id: "1", role: "user", content: "hỏi", status: "done" },
          { id: "2", role: "assistant", content: "đang", status: "streaming" },
          { id: 3, role: "user", content: "x" },
          { id: "4", role: "hacker", content: "x" },
          null,
        ],
      })
    );
    const chat = readChat(KEY);
    expect(chat.sessionId).toBe("s1");
    expect(chat.messages.map((m) => [m.id, m.status])).toEqual([
      ["1", "done"],
      ["2", "stopped"],
    ]);
  });

  it("localStorage ném lỗi (bị chặn) -> đọc/ghi không làm hỏng chat; chỉ giữ MAX_STORED tin", () => {
    const many = Array.from({ length: MAX_STORED + 5 }, (_, i) => ({ id: String(i), role: "user" as const, content: "x", status: "done" as const }));
    writeChat(KEY, { sessionId: "s", messages: many });
    expect(JSON.parse(localStorage.getItem(KEY)!).messages).toHaveLength(MAX_STORED);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readChat(KEY).messages).toEqual([]);
    expect(() => writeChat(KEY, { sessionId: "s", messages: [] })).not.toThrow();
  });
});

describe("chat-storage — ngữ cảnh và thẻ hành động", () => {
  it("lưu theo khoá riêng từng người dùng: page/attachments của người này không nằm trong bộ nhớ người khác", () => {
    writeChat(chatStorageKey("u1"), {
      sessionId: "s1",
      messages: [
        {
          id: "1",
          role: "user",
          content: "hỏi",
          status: "done",
          page: { kind: "parent_child", id: "kid-1", path: "/parent/children/kid-1" },
          attachments: [{ kind: "child", id: "kid-1", title: "Bé An" }],
        },
      ],
    });
    expect(readChat(chatStorageKey("u1")).messages[0].attachments).toEqual([{ kind: "child", id: "kid-1", title: "Bé An" }]);
    expect(readChat(chatStorageKey("u2")).messages).toEqual([]);
    expect(localStorage.getItem(chatStorageKey("u2"))).toBeNull();
    expect(chatStorageKey("u1")).not.toBe(chatStorageKey("u2"));
  });

  it("thẻ hành động đọc lại vẫn qua bộ lọc: bỏ thẻ dẫn ra ngoài và bỏ trạng thái đã lệch thứ tự", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        sessionId: "s1",
        messages: [
          {
            id: "2",
            role: "assistant",
            content: "x",
            status: "done",
            actions: [
              { kind: "open_course", target_id: "c", label: "x", href: "javascript:alert(1)" },
              { kind: "message_teacher", target_id: "t1", label: "Nhắn cô", text: "hi" },
            ],
            actionStatuses: ["sent", "pending"],
          },
          {
            id: "3",
            role: "assistant",
            content: "y",
            status: "done",
            actions: [{ kind: "message_child", target_id: "k1", label: "Nhắn con" }],
            actionStatuses: ["sent"],
          },
        ],
      })
    );
    const [first, second] = readChat(KEY).messages;
    expect(first.actions).toEqual([{ kind: "message_teacher", target_id: "t1", label: "Nhắn cô", text: "hi" }]);
    expect(first.actionStatuses).toBeUndefined();
    expect(second.actionStatuses).toEqual(["sent"]);
  });
});
