/**
 * Server-side API client for Next.js Server Components
 * Forwards cookies from the request for authentication
 */

import { cookies } from "next/headers";
import { getPublicApiBaseUrl } from "@/lib/server-fetchers/base-url";

interface FetchOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: unknown;
  cache?: RequestCache;
  next?: { revalidate?: number | false; tags?: string[] };
}

/**
 * Lỗi HTTP phía server, có mang theo status code.
 *
 * Trước đây `serverFetch` ném `Error` trần, nên tầng gọi KHÔNG thể phân biệt
 * "404 — tài nguyên không tồn tại" với "500 — backend hỏng" hay "mất kết nối".
 * Vì không phân biệt được nên các catch trong `server-fetchers/` phải nuốt mọi
 * lỗi, và lỗi hạ tầng bị hiển thị thành dữ liệu rỗng (xem I1 của
 * plans/reports/t1k-code-reviewer-260912-1056-web-pr15-remove-mockdata.md).
 * Có status rồi thì chỉ xử lý riêng đúng trường hợp 404, còn lại ném lên.
 */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    /**
     * Body JSON gốc nếu parse được (issue #58 review vòng 2, §7.4). Lỗi 403 uy quyền của
     * nhóm livestream/chat/whiteboard trả `{message: <MÃ CỐ ĐỊNH>, error: <chuỗi Go gốc>}` —
     * `message` ở ĐÂY (property của Error) vẫn giữ format cũ ("API Error: ...") để không đổi
     * hành vi những nơi đã dựa vào nó; nơi cần phân biệt lý do 403 đọc `body?.message`.
     */
    public body?: { message?: string; error?: string; code?: string }
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/**
 * Server-side fetch with cookie forwarding
 */
export async function serverFetch<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const { method = "GET", body, cache, next } = options;

  // Node `fetch` không nhận URL tương đối ("/api" trong .env.production), nên base URL phải
  // đi qua `getPublicApiBaseUrl()` (BACKEND_URL trước, bỏ qua giá trị không phải http(s)).
  // Đọc mỗi lần gọi để BACKEND_URL runtime có hiệu lực, không bị đóng băng lúc nạp module.
  const response = await fetch(`${getPublicApiBaseUrl()}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieHeader,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: cache ?? "no-store",
    next,
    credentials: "include",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new HttpError(response.status, `API Error: ${response.status} ${response.statusText}`, body);
  }

  const data = await response.json();
  return data.data ?? data;
}

/**
 * Server-side API methods
 */
export const serverApi = {
  get: <T>(endpoint: string, options?: Omit<FetchOptions, "method" | "body">) =>
    serverFetch<T>(endpoint, { ...options, method: "GET" }),

  post: <T>(endpoint: string, body?: unknown, options?: Omit<FetchOptions, "method">) =>
    serverFetch<T>(endpoint, { ...options, method: "POST", body }),
};
