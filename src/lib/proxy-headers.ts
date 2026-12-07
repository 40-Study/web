/**
 * Same-origin API proxy — request/response helpers.
 *
 * Extracted from `src/app/api/[...path]/route.ts` because a Next.js App
 * Router route file may only export HTTP method handlers (`GET`, `POST`, …)
 * plus a small allow-listed set of config keys (`runtime`, `dynamic`, …).
 * Any other export (a plain helper function/const) fails the generated
 * route-type constraint at build time — see plans/reports/tester-260909-1340-build-test-baseline.md.
 */
import { NextRequest, NextResponse } from "next/server";
import axios, { AxiosRequestHeaders } from "axios";
import { DEFAULT_BACKEND_ORIGIN } from "@/lib/default-backend-url";

const BACKEND_TIMEOUT_MS = 15_000;
/** Route chờ máy chấm/AI trả lời đồng bộ: backend tự giới hạn ~90 s, proxy phải đợi lâu hơn thế, nếu không trả 502 sớm. */
const LONG_BACKEND_TIMEOUT_MS = 100_000;
const LONG_RUNNING_POST_PATHS: readonly RegExp[] = [
  /^open-design\/generate$/,
  /^contests\/[^/]+\/code\/(run|submit)$/,
  /^lessons\/[^/]+\/exercises\/[^/]+\/(run|submit)$/,
  /^submissions\/execute$/,
  // Chạy thử bài tập live (POST /submissions thì chấm nền, trả ngay nên giữ 15 s).
  /^submissions\/(run|run-custom)$/,
];

// ─── Lane C (contract C2, 29/11): trợ lý AI ────────────────────────────────
// Qwen chạy CPU: backend chờ tới 60 s cho chat/code-hint (vừa trong 100 s) và 120 s cho tạo quiz (cần mức riêng).
// Chỉ các path này được nới; mọi path khác giữ nguyên mức cũ. `study-assist/intervention/trigger` sinh quiz can thiệp bằng AI
// (60–90 s): proxy chỉ chờ 15 s thì học viên nhận 502 trong khi backend vẫn tạo xong quiz, lần xin kế tiếp bị 409 STUDY_QUIZ_OPEN.
const AI_LONG_POST_PATHS: readonly RegExp[] = [
  /^ai\/(chat|code-hint)$/,
  /^study-assist\/generate$/,
  /^study-assist\/intervention\/trigger$/,
];
const AI_QUIZ_POST_PATH = /^ai\/quiz\/generate$/;
const AI_QUIZ_TIMEOUT_MS = 130_000;
/** Path SSE duy nhất được chuyển tiếp dạng luồng (không gom buffer, không timeout của proxy). */
const AI_STREAM_POST_PATH = "ai/chat/stream";

function backendTimeoutMs(method: string, encodedPath: string): number {
  if (method === "POST" && encodedPath === "study-assist/transcribe") return 320_000;
  if (method === "POST" && AI_QUIZ_POST_PATH.test(encodedPath)) return AI_QUIZ_TIMEOUT_MS;
  const long =
    method === "POST" &&
    [...LONG_RUNNING_POST_PATHS, ...AI_LONG_POST_PATHS].some((pattern) => pattern.test(encodedPath));
  return long ? LONG_BACKEND_TIMEOUT_MS : BACKEND_TIMEOUT_MS;
}

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

export const PROXY_FAILURE = {
  error: {
    code: "BAD_GATEWAY",
    message: "Backend service unavailable",
  },
} as const;

function resolveBackendUrl(request: NextRequest): string {
  if (process.env.BACKEND_URL) {
    return process.env.BACKEND_URL.replace(/\/$/, "");
  }

  const hostHeader =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.hostname;
  const host = (hostHeader || "").toLowerCase();
  if (host.includes("localhost") || host.includes("127.0.0.1")) {
    return DEFAULT_BACKEND_ORIGIN;
  }

  return "https://api.fortex.ai.vn";
}

function connectionHeaderNames(headers: Headers): Set<string> {
  const names = new Set<string>();
  for (const name of (headers.get("connection") ?? "").split(",")) {
    const normalized = name.trim().toLowerCase();
    if (normalized) names.add(normalized);
  }
  return names;
}

export function copyEndToEndHeaders(source: Headers, options: { request: boolean }): Headers {
  const result = new Headers();
  const connectionHeaders = connectionHeaderNames(source);

  source.forEach((value, key) => {
    const normalized = key.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(normalized) ||
      connectionHeaders.has(normalized) ||
      (options.request && normalized === "host") ||
      normalized === "set-cookie"
    ) {
      return;
    }
    result.append(key, value);
  });

  return result;
}

/**
 * Review PR #25 vòng 2 (contract với lane backend): item trước dùng
 * `request.ip` để tự gắn thêm IP client — nhưng Next.js 14.2.20 KHÔNG điền
 * `request.ip` cho App Router Route Handler chạy `runtime = "nodejs"` (route
 * này khai `export const runtime = "nodejs"` ở đầu file); trường đó chỉ có ở
 * Edge runtime hoặc nền tảng có cắm sẵn (Vercel). Nên `clientIp` luôn
 * `undefined` ở đây, và bản trước đó khi `undefined` sẽ chủ động XOÁ
 * `x-forwarded-for` — kể cả khi Next đã tự có sẵn giá trị đúng.
 *
 * Next tự đặt `x-forwarded-for ??= socket.remoteAddress` lên request thô
 * TRƯỚC khi request tới route handler (base-server.js:529 trong bản
 * 14.2.20 đang cài) — nghĩa là `request.headers.get("x-forwarded-for")` ở
 * đây ĐÃ mang giá trị đúng: chuỗi XFF client tự gửi (nếu có — Next append
 * IP của chính nó vào, không thay thế) hoặc địa chỉ socket ngay lập tức nếu
 * client không gửi gì. Việc của hop này chỉ là CHUYỂN TIẾP NGUYÊN GIÁ TRỊ
 * đó xuống backend — không xoá, không tự bịa thêm IP nào khác.
 *
 * Backend (#69 BLOCKER) chỉ tin header này khi TCP peer (chính Next server)
 * nằm trong TRUSTED_PROXIES — việc "attest" nằm ở phía backend (peer trust),
 * không phải ở hop Next này phải tự gắn thêm gì.
 */
export function resolveForwardedFor(request: NextRequest): string | undefined {
  return request.headers.get("x-forwarded-for") ?? undefined;
}

export function normalizeSetCookie(cookie: string, request: NextRequest): string {
  const isLocalHttp =
    request.nextUrl.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(request.nextUrl.hostname);

  return cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => {
      const lower = part.toLowerCase();
      if (lower.startsWith("domain=")) return false;
      if (isLocalHttp && lower === "secure") return false;
      return true;
    })
    .map((part) => (isLocalHttp && part.toLowerCase() === "samesite=none" ? "SameSite=Lax" : part))
    .join("; ");
}

export async function proxyRequest(request: NextRequest, path: string[]) {
  const backendUrl = resolveBackendUrl(request);
  const encodedPath = path.map((segment) => encodeURIComponent(segment)).join("/");
  const targetUrl = `${backendUrl}/api/${encodedPath}${request.nextUrl.search}`;
  const requestHeaders = copyEndToEndHeaders(request.headers, { request: true });
  const forwardedFor = resolveForwardedFor(request);
  if (forwardedFor) {
    requestHeaders.set("x-forwarded-for", forwardedFor);
  } else {
    requestHeaders.delete("x-forwarded-for");
  }
  const requestBody =
    request.method !== "GET" && request.method !== "HEAD" ? await request.arrayBuffer() : undefined;

  if (request.method === "POST" && encodedPath === AI_STREAM_POST_PATH) {
    return proxyEventStream(request, targetUrl, requestHeaders, requestBody);
  }

  try {
    const response = await axios.request<ArrayBuffer>({
      url: targetUrl,
      method: request.method,
      headers: Object.fromEntries(requestHeaders.entries()) as AxiosRequestHeaders,
      data: requestBody,
      responseType: "arraybuffer",
      timeout: backendTimeoutMs(request.method, encodedPath),
      signal: request.signal,
      maxRedirects: 0,
      validateStatus: () => true,
    });

    const sourceResponseHeaders = new Headers();
    Object.entries(response.headers).forEach(([key, value]) => {
      if (!value || key.toLowerCase() === "set-cookie") return;
      if (Array.isArray(value)) {
        for (const item of value) sourceResponseHeaders.append(key, String(item));
      } else {
        sourceResponseHeaders.append(key, String(value));
      }
    });
    const responseHeaders = copyEndToEndHeaders(sourceResponseHeaders, { request: false });

    const setCookieHeader = response.headers["set-cookie"];
    const setCookies = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : typeof setCookieHeader === "string"
        ? [setCookieHeader]
        : [];
    for (const cookie of setCookies) {
      responseHeaders.append("set-cookie", normalizeSetCookie(cookie, request));
    }

    // Fetch/Response forbids a body for these statuses. Axios represents an empty
    // upstream response as an ArrayBuffer, and passing that buffer to NextResponse
    // throws; the catch below used to turn a successful 204 into a misleading 502.
    const responseBody =
      request.method === "HEAD" || [204, 205, 304].includes(response.status) ? null : response.data;
    return new NextResponse(responseBody, {
      status: response.status,
      statusText: response.statusText || undefined,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(PROXY_FAILURE, { status: 502 });
  }
}

/**
 * Lane C: chuyển tiếp `POST /api/ai/chat/stream` (SSE) theo luồng. Nhánh axios ở trên đọc TOÀN BỘ body (arraybuffer)
 * rồi mới trả, nên chữ chỉ tới trình duyệt khi AI viết xong. Ở đây trả thẳng `upstream.body` (ReadableStream).
 *
 * - Lọc header y như nhánh axios (hop-by-hop, Set-Cookie chuẩn hoá lại), chuyển tiếp X-AI-Session-Id cùng các header khác.
 * - Bỏ content-encoding/content-length: fetch đã giải nén body, giữ lại thì trình duyệt giải nén lần hai.
 * - Không đặt timeout ở proxy (backend tự giới hạn 120 s); `request.signal` huỷ fetch upstream khi client ngắt.
 * - Lỗi trước khi có response (backend tắt) trả 502 như nhánh axios; 503 JSON của backend đi qua nguyên vẹn.
 */
async function proxyEventStream(
  request: NextRequest,
  targetUrl: string,
  requestHeaders: Headers,
  requestBody: ArrayBuffer | undefined
): Promise<Response> {
  let upstream: Response;
  // fetch tự tính độ dài body; giữ content-length của request gốc thì undici có thể từ chối.
  const forwardHeaders = new Headers(requestHeaders);
  forwardHeaders.delete("content-length");
  try {
    upstream = await fetch(targetUrl, {
      method: "POST",
      headers: forwardHeaders,
      body: requestBody,
      signal: request.signal,
      redirect: "manual",
    });
  } catch {
    return NextResponse.json(PROXY_FAILURE, { status: 502 });
  }
  const headers = copyEndToEndHeaders(upstream.headers, { request: false });
  headers.delete("content-encoding");
  headers.delete("content-length");
  const setCookies = typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
  for (const cookie of setCookies) headers.append("set-cookie", normalizeSetCookie(cookie, request));
  if ((upstream.headers.get("content-type") ?? "").includes("text/event-stream")) {
    headers.set("cache-control", "no-cache");
    headers.set("x-accel-buffering", "no");
  }
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText || undefined, headers });
}
