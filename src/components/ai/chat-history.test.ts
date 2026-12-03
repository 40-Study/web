import { describe, expect, it } from "vitest";
import { HISTORY_MAX_MESSAGES, buildChatHistory } from "./chat-history";
import type { ChatMessage } from "./chat-storage";

const msg = (id: string, role: ChatMessage["role"], content: string, status: ChatMessage["status"] = "done"): ChatMessage => ({
  id,
  role,
  content,
  status,
});

describe("buildChatHistory", () => {
  it("lấy các tin trước câu hỏi hiện tại, không gồm câu hỏi và tin trả lời đang chạy", () => {
    const messages = [
      msg("1", "user", "lịch tuần này?"),
      msg("2", "assistant", "Thứ Hai 19:00 Toán 11."),
      msg("3", "user", "buổi đó học gì?"),
      msg("4", "assistant", "", "streaming"),
    ];
    expect(buildChatHistory(messages, "4")).toEqual([
      { role: "user", content: "lịch tuần này?" },
      { role: "assistant", content: "Thứ Hai 19:00 Toán 11." },
    ]);
  });

  it("bỏ tin lỗi, tin dừng giữa chừng và tin rỗng", () => {
    const messages = [
      msg("1", "user", "a"),
      msg("2", "assistant", "", "error"),
      msg("3", "user", "b"),
      msg("4", "assistant", "nửa chừng", "stopped"),
      msg("5", "user", "c"),
      msg("6", "assistant", "xong"),
      msg("7", "user", "d"),
      msg("8", "assistant", "", "streaming"),
    ];
    expect(buildChatHistory(messages, "8").map((m) => m.content)).toEqual(["a", "b", "c", "xong"]);
  });

  it("thử lại một câu cũ chỉ lấy phần đứng trước nó", () => {
    const messages = [
      msg("1", "user", "q1"),
      msg("2", "assistant", "a1"),
      msg("3", "user", "q2"),
      msg("4", "assistant", "", "streaming"),
      msg("5", "user", "q3"),
      msg("6", "assistant", "a3"),
    ];
    expect(buildChatHistory(messages, "4").map((m) => m.content)).toEqual(["q1", "a1"]);
  });

  it("chỉ giữ các tin gần nhất và cắt độ dài", () => {
    const messages: ChatMessage[] = [];
    for (let i = 0; i < 30; i++) {
      messages.push(msg(`u${i}`, "user", `q${i}`), msg(`a${i}`, "assistant", i === 29 ? "x".repeat(9000) : `a${i}`));
    }
    messages.push(msg("uq", "user", "câu hiện tại"), msg("r", "assistant", "", "streaming"));
    const history = buildChatHistory(messages, "r");
    expect(history).toHaveLength(HISTORY_MAX_MESSAGES);
    expect(history[history.length - 1].content).toHaveLength(4000);
    expect(history[0].role).toBe("user");
  });

  it("không có tin trả lời tương ứng thì không ném lỗi", () => {
    expect(buildChatHistory([], "r")).toEqual([]);
  });
});
