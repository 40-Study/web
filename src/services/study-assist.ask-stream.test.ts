import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ refreshSession: refresh, api: {} }));

import { streamStudyAsk } from "./study-assist.service";

const enc = new TextEncoder();

function sse(parts: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const p of parts) controller.enqueue(enc.encode(p));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const card = {
  kind: "create_live_assignment",
  target_id: "draft-1",
  label: "Giao bài: Tổng hai số",
  payload: { kind: "code", title: "Tổng hai số", tests_total: 5, tests_hidden: 3, verification: "passed" },
};

describe("streamStudyAsk: thẻ hành động", () => {
  it("chuyển tiếp thẻ đã chuẩn hoá từ sự kiện cuối và bỏ thẻ lạ", async () => {
    fetchMock.mockResolvedValue(
      sse([
        'data: {"chunk":"Đã soạn bài.","is_final":false}\n\n',
        `data: ${JSON.stringify({ chunk: "", is_final: true, session_id: "chat-1", actions: [card, { kind: "delete_everything", target_id: "x", label: "x" }] })}\n\n`,
      ])
    );
    const chunks: string[] = [];
    const out = await streamStudyAsk({ session_id: "s1", question: "Giao bài tổng hai số" }, (c) => chunks.push(c), new AbortController().signal);
    expect(chunks.join("")).toBe("Đã soạn bài.");
    expect(out.outcome).toBe("completed");
    expect(out.sessionId).toBe("chat-1");
    expect(out.actions).toEqual([card]);
  });

  it("không có actions thì kết quả không có trường actions (học sinh hỏi đáp như cũ)", async () => {
    fetchMock.mockResolvedValue(sse(['data: {"chunk":"Chào","is_final":false}\n\ndata: {"chunk":"","is_final":true}\n\n']));
    const out = await streamStudyAsk({ session_id: "s1", question: "hi" }, () => {}, new AbortController().signal);
    expect(out).toEqual({ outcome: "completed", sessionId: undefined });
    expect("actions" in out).toBe(false);
  });
});
