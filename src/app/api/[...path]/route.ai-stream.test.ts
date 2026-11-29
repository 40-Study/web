/**
 * Lane C (contract C2): proxy chuyển tiếp SSE /api/ai/chat/stream theo luồng; timeout dài chỉ cho 3 path AI.
 */
import { NextRequest } from "next/server";
import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxyRequest } from "@/lib/proxy-headers";

vi.mock("axios", () => ({ default: { request: vi.fn() } }));
const requestMock = vi.mocked(axios.request);
const fetchMock = vi.fn();

const enc = new TextEncoder();
const post = (path: string, init: { signal?: AbortSignal } = {}) =>
  new NextRequest(`http://localhost/api/${path}`, {
    method: "POST",
    headers: { cookie: "access_token=t", "content-type": "application/json" },
    body: '{"message":"hi"}',
    signal: init.signal,
  });

beforeEach(() => {
  requestMock.mockReset().mockResolvedValue({ data: new ArrayBuffer(0), status: 200, statusText: "OK", headers: {} });
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  delete process.env.BACKEND_URL;
});
afterEach(() => vi.unstubAllGlobals());

describe("proxy — ai/chat/stream", () => {
  it("trả body dần (chunk đầu tới trước khi upstream viết xong), giữ lọc header, thêm no-cache/X-Accel-Buffering, chuyển X-AI-Session-Id", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const body = new ReadableStream<Uint8Array>({
      async start(c) {
        c.enqueue(enc.encode('data: {"chunk":"Xin","is_final":false}\n\n'));
        await gate;
        c.enqueue(enc.encode('data: {"chunk":"","is_final":true}\n\n'));
        c.close();
      },
    });
    const upstreamHeaders = new Headers({
      "content-type": "text/event-stream; charset=utf-8",
      "content-encoding": "gzip",
      connection: "keep-alive",
      "x-ai-session-id": "sess-1",
    });
    upstreamHeaders.append("set-cookie", "access_token=new; Domain=api.fortex.ai.vn; Path=/; Secure; SameSite=None");
    fetchMock.mockResolvedValue(new Response(body, { status: 200, headers: upstreamHeaders }));

    const res = await proxyRequest(post("ai/chat/stream"), ["ai", "chat", "stream"]);
    expect(requestMock).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:5001/api/ai/chat/stream");
    expect((init.headers as Headers).get("cookie")).toBe("access_token=t");
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe('{"message":"hi"}');

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(res.headers.get("x-accel-buffering")).toBe("no");
    expect(res.headers.get("x-ai-session-id")).toBe("sess-1");
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(res.headers.get("connection")).toBeNull();
    expect(res.headers.get("set-cookie")).toBe("access_token=new; Path=/; SameSite=Lax");

    const reader = res.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain('"chunk":"Xin"');
    release();
    const second = await reader.read();
    expect(new TextDecoder().decode(second.value)).toContain('"is_final":true');
  });

  it("client ngắt -> signal của fetch upstream bị huỷ", async () => {
    const abort = new AbortController();
    fetchMock.mockResolvedValue(new Response(new ReadableStream(), { status: 200, headers: { "content-type": "text/event-stream" } }));
    await proxyRequest(post("ai/chat/stream", { signal: abort.signal }), ["ai", "chat", "stream"]);
    const signal = fetchMock.mock.calls[0][1].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    abort.abort();
    expect(signal.aborted).toBe(true);
  });

  it("503 JSON của backend đi qua nguyên vẹn; backend tắt -> 502", async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"code":"ai_unavailable"}', { status: 503, headers: { "content-type": "application/json" } }));
    const res = await proxyRequest(post("ai/chat/stream"), ["ai", "chat", "stream"]);
    expect(res.status).toBe(503);
    expect(await res.text()).toBe('{"code":"ai_unavailable"}');
    expect(res.headers.get("x-accel-buffering")).toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await proxyRequest(post("ai/chat/stream"), ["ai", "chat", "stream"])).status).toBe(502);
  });
});

describe("proxy — timeout theo path", () => {
  const timeoutFor = async (method: string, path: string) => {
    requestMock.mockClear();
    const req = new NextRequest(`http://localhost/api/${path}`, { method, ...(method === "POST" ? { body: "{}" } : {}) });
    await proxyRequest(req, path.split("/"));
    return requestMock.mock.calls[0][0].timeout;
  };

  it("chỉ ai/chat, ai/code-hint (100 s) và ai/quiz/generate (130 s) được nới; path khác giữ 15 s", async () => {
    expect(await timeoutFor("POST", "ai/chat")).toBe(100_000);
    expect(await timeoutFor("POST", "ai/code-hint")).toBe(100_000);
    expect(await timeoutFor("POST", "ai/quiz/generate")).toBe(130_000);
    expect(await timeoutFor("GET", "ai/health")).toBe(15_000);
    expect(await timeoutFor("GET", "ai/chat")).toBe(15_000);
    expect(await timeoutFor("POST", "courses")).toBe(15_000);
    expect(await timeoutFor("POST", "ai/chat/extra")).toBe(15_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
