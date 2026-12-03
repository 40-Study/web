import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ refreshSession: refresh, api: {} }));

import { AiUnavailableError } from "@/services/ai.service";
import { AuthError } from "@/lib/errors";
import { StreamNotSupportedError, streamChat } from "./chat-stream-client";

const enc = new TextEncoder();

function sse(parts: string[], status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const p of parts) controller.enqueue(enc.encode(p));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("streamChat", () => {
  it("gửi đúng body + cookie, ghép chunk bị cắt giữa dòng, dừng ở is_final", async () => {
    fetchMock.mockResolvedValue(
      sse(['data: {"chunk":"Xin ","is_fi', 'nal":false}\n\ndata: {"chunk":"chào","is_final":false}\n', '\ndata: {"chunk":"","is_final":true}\n\n'])
    );
    const chunks: string[] = [];
    const out = await streamChat({ session_id: "s1", message: "hi" }, (c) => chunks.push(c), new AbortController().signal);
    expect(out).toEqual({ outcome: "completed", sessionId: undefined });
    expect(chunks.join("")).toBe("Xin chào");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/ai/chat/stream");
    expect(init.credentials).toBe("include");
    expect(JSON.parse(init.body)).toEqual({ session_id: "s1", message: "hi" });
  });

  it("503 ai_unavailable trước khi mở SSE -> AiUnavailableError", async () => {
    fetchMock.mockResolvedValue(json(503, { message: "x", code: "ai_unavailable", error: "ai_unavailable" }));
    await expect(streamChat({ message: "hi" }, () => {}, new AbortController().signal)).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it("lỗi giữa chừng: giữ phần chữ đã nhận rồi ném AiUnavailableError", async () => {
    fetchMock.mockResolvedValue(sse(['data: {"chunk":"Một phần","is_final":false}\n\n', 'data: {"error":"ai_unavailable"}\n\n']));
    const chunks: string[] = [];
    await expect(streamChat({ message: "hi" }, (c) => chunks.push(c), new AbortController().signal)).rejects.toBeInstanceOf(
      AiUnavailableError
    );
    expect(chunks).toEqual(["Một phần"]);
  });

  it("404 (backend chưa có route stream) hoặc trả JSON thay vì SSE -> StreamNotSupportedError để rơi về POST", async () => {
    fetchMock.mockResolvedValueOnce(json(404, { message: "not found" }));
    await expect(streamChat({ message: "hi" }, () => {}, new AbortController().signal)).rejects.toBeInstanceOf(StreamNotSupportedError);
    fetchMock.mockResolvedValueOnce(json(200, { data: {} }));
    await expect(streamChat({ message: "hi" }, () => {}, new AbortController().signal)).rejects.toBeInstanceOf(StreamNotSupportedError);
  });

  it("401 -> làm mới phiên một lần rồi gọi lại; refresh hỏng -> AuthError", async () => {
    fetchMock.mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(sse(['data: {"chunk":"ok","is_final":true}\n\n']));
    const chunks: string[] = [];
    await streamChat({ message: "hi" }, (c) => chunks.push(c), new AbortController().signal);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(chunks).toEqual(["ok"]);

    refresh.mockRejectedValueOnce(new Error("refresh failed"));
    fetchMock.mockResolvedValueOnce(json(401, {}));
    await expect(streamChat({ message: "hi" }, () => {}, new AbortController().signal)).rejects.toBeInstanceOf(AuthError);
  });

  it("người dùng bấm dừng -> 'aborted', không ném lỗi", async () => {
    const abort = new AbortController();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))
        )
    );
    const pending = streamChat({ message: "hi" }, () => {}, abort.signal);
    abort.abort();
    await expect(pending).resolves.toEqual({ outcome: "aborted" });
  });

  it("session_id: đọc header X-AI-Session-Id; event cuối có session_id thì thắng", async () => {
    const withHeader = (parts: string[]) => {
      const r = sse(parts);
      r.headers.set("X-AI-Session-Id", "hdr-1");
      return r;
    };
    fetchMock.mockResolvedValueOnce(withHeader(['data: {"chunk":"a","is_final":true}\n\n']));
    expect((await streamChat({ message: "hi" }, () => {}, new AbortController().signal)).sessionId).toBe("hdr-1");
    fetchMock.mockResolvedValueOnce(withHeader(['data: {"chunk":"a","is_final":false}\n\ndata: {"chunk":"","is_final":true,"session_id":"evt-2"}\n\n']));
    expect((await streamChat({ message: "hi" }, () => {}, new AbortController().signal)).sessionId).toBe("evt-2");
  });

  it("trả actions của event cuối; không có thì để trống", async () => {
    fetchMock.mockResolvedValueOnce(
      sse([
        'data: {"chunk":"Em gợi ý nhắn cô.","is_final":false}\n\n',
        'data: {"chunk":"","is_final":true,"actions":[{"kind":"message_teacher","target_id":"t1","label":"Nhắn cô Lan","text":"Chào cô"},{"kind":"open_lesson","target_id":"l1","label":"Mở bài 1","href":"/learn/py/l1"}]}\n\n',
      ])
    );
    const out = await streamChat({ message: "hi" }, () => {}, new AbortController().signal);
    expect(out.actions).toEqual([
      { kind: "message_teacher", target_id: "t1", label: "Nhắn cô Lan", text: "Chào cô" },
      { kind: "open_lesson", target_id: "l1", label: "Mở bài 1", href: "/learn/py/l1" },
    ]);

    fetchMock.mockResolvedValueOnce(sse(['data: {"chunk":"a","is_final":true}\n\n']));
    expect((await streamChat({ message: "hi" }, () => {}, new AbortController().signal)).actions).toBeUndefined();
  });

  it("gửi page và attachments nguyên vẹn trong body", async () => {
    fetchMock.mockResolvedValueOnce(sse(['data: {"chunk":"a","is_final":true}\n\n']));
    const input = {
      message: "hi",
      page: { kind: "lesson" as const, id: "l1", path: "/learn/py/l1" },
      attachments: [{ kind: "course" as const, id: "c1" }],
    };
    await streamChat(input, () => {}, new AbortController().signal);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(input);
  });
});
