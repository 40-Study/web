import { describe, expect, it } from "vitest";
import type { ChatMessage } from "./chat-storage";
import { replyAnnouncement } from "./reply-announcement";

const user: ChatMessage = { id: "u", role: "user", content: "hỏi", status: "done" };
const reply = (status: ChatMessage["status"]): ChatMessage => ({
  id: "a",
  role: "assistant",
  content: "trả lời đang stream",
  status,
});

describe("replyAnnouncement", () => {
  it("is silent while a reply streams", () => {
    expect(replyAnnouncement([user, reply("streaming")], true)).toBe("");
  });

  it("announces once when a reply completes", () => {
    expect(replyAnnouncement([user, reply("done")], false)).toBe("Trợ lý AI đã trả lời.");
  });

  it("announces failure for unavailable or error replies", () => {
    expect(replyAnnouncement([user, reply("unavailable")], false)).toBe("Trợ lý AI chưa trả lời được.");
    expect(replyAnnouncement([user, reply("error")], false)).toBe("Trợ lý AI chưa trả lời được.");
  });

  it("is empty with no assistant message", () => {
    expect(replyAnnouncement([user], false)).toBe("");
  });
});
