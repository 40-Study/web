/**
 * Custom Axios client
 *
 * - access_token + refresh_token: httpOnly cookies, backend set, browser tự gửi
 * - Frontend KHÔNG lưu/đọc token — chỉ cần withCredentials: true
 * - 401 → gọi /auth/refresh-token (cookie tự gửi) → retry request gốc
 */

import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import {
  ApiError,
  AuthError,
  ForbiddenError,
  ValidationError,
  NetworkError,
  RateLimitError,
  NotFoundError,
} from "./errors";
import { isUserFacingServerErrorCode } from "./contract-error-codes";
import { classifyRefreshFailure } from "./session-failure-policy";
import {
  AUTH_ROLE_CHANGED_EVENT,
  PLATFORM_FEE_EXPIRED_CODE,
  PLATFORM_FEE_EXPIRED_EVENT,
  type AuthRoleChangedDetail,
  type PlatformFeeExpiredDetail,
} from "./auth-events";
import { useAuthStore } from "@/stores/auth.store";
import { DEFAULT_API_BASE_URL } from "@/lib/default-backend-url";
import { HAS_VIETNAMESE_DIACRITICS } from "@/lib/error-messages";
import { extractErrorMessage, type ErrorResponseBody } from "@/lib/extract-error-message";

function resolveApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "/api";
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (process.env.NODE_ENV === "production") {
    return "/api";
  }
  return DEFAULT_API_BASE_URL;
}

const API_BASE_URL = resolveApiBaseUrl();

// ─── Axios instance ─────────────────────────────────────────────────────────

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Browser tự gửi cookies mọi request
  timeout: 15_000,
  headers: { "Content-Type": "application/json" },
});

// ─── Refresh logic (deduplicate concurrent 401s) ────────────────────────────

let refreshPromise: Promise<void> | null = null;
let isRefreshing = false;
/** Số luồng đang tự xử lý đổi vai (xem suppressRoleChangedEvent); > 0 thì refresh không phát AUTH_ROLE_CHANGED_EVENT. */
let localRoleChangeHandlers = 0;
/** role_changed gần nhất bị nuốt trong lúc chặn; phát bù khi nhả nếu luồng cục bộ không tự xử lý. */
let suppressedRoleChange: AuthRoleChangedDetail | null = null;

function dispatchRoleChanged(detail: AuthRoleChangedDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AuthRoleChangedDetail>(AUTH_ROLE_CHANGED_EVENT, { detail }));
}

/**
 * Trang tự xử lý việc vai đổi phía server (vd. nhận quyền sở hữu tổ chức: tự chuyển sang vai Chủ tổ chức rồi vào /org).
 * Trong lúc giữ, refresh trả `role_changed` KHÔNG phát AUTH_ROLE_CHANGED_EVENT, để handler chung (applyServerRoleChange)
 * không tải lại trang về trang chủ của vai cũ chen ngang. Trả hàm nhả (gọi nhiều lần vô hại):
 * `release({ handled: true })` khi luồng cục bộ đã tự nạp lại phiên; `release()` thì phát bù sự kiện đã bị nuốt (nếu có)
 * để handler chung vẫn đưa người dùng về đúng vai.
 */
export function suppressRoleChangedEvent(): (options?: { handled?: boolean }) => void {
  localRoleChangeHandlers++;
  let released = false;
  return (options) => {
    if (released) return;
    released = true;
    localRoleChangeHandlers--;
    if (options?.handled) {
      suppressedRoleChange = null;
      return;
    }
    if (localRoleChangeHandlers === 0 && suppressedRoleChange) {
      const detail = suppressedRoleChange;
      suppressedRoleChange = null;
      dispatchRoleChanged(detail);
    }
  };
}

type RefreshResponseBody = {
  data?: { role_changed?: boolean; active_role?: string };
};

async function doRefresh(): Promise<void> {
  // Gọi refresh — cookies tự gửi, backend set cookie mới
  const res = await axios.post<RefreshResponseBody>(
    `${API_BASE_URL}/auth/refresh-token`,
    {},
    { withCredentials: true, timeout: 10_000 }
  );

  // Phase 3 (contract mục C): admin duyệt hồ sơ giảng viên → access token cũ bị 401
  // ROLE_CHANGED, refresh vẫn thành công và trả role_changed + active_role mới. Phát event
  // NGAY TẠI ĐÂY (không phải sau `await refreshPromise`) để nhiều request 401 đồng thời dùng
  // chung 1 lần refresh chỉ phát đúng 1 event.
  const payload = res?.data?.data;
  if (payload?.role_changed === true) {
    const detail = { activeRole: payload.active_role ?? null };
    if (localRoleChangeHandlers > 0) suppressedRoleChange = detail;
    else dispatchRoleChanged(detail);
  }
}

/** Shares the single cookie refresh between the main app and the live classroom. */
export async function refreshSession(): Promise<void> {
  if (!isRefreshing) {
    isRefreshing = true;
    refreshPromise = doRefresh().finally(() => {
      isRefreshing = false;
      refreshPromise = null;
    });
  }
  await refreshPromise;
}

// ─── Khi nào 401 KHÔNG được gọi refresh (C2, QA khách 260928) ───────────────
//
// Trước đây MỌI 401 đều gọi refresh, kể cả gõ sai mật khẩu. Hồi đó refresh còn dùng chung bucket
// 5 lần/phút/IP với `/auth/login` nên người dùng bị 429 ngay lần thứ 4. Từ backend #69 (28/09/2026)
// `/auth/refresh-token` có bucket riêng 30 lần/phút/IP (`postAuthRateLimiter`), không còn tốn quota
// của login, nhưng gọi refresh ở đây vẫn là request thừa. Hai trường hợp refresh chắc chắn vô ích:
//  1. Request tự nó là bước xác thực (gửi mật khẩu / OTP / token): 401 nghĩa là thông tin sai,
//     không phải access token hết hạn. KHÔNG gồm /auth/me, /auth/my-roles... (cần refresh để khôi
//     phục phiên), nên so khớp CHÍNH XÁC đường dẫn, không dùng tiền tố "/auth/".
//     CỐ Ý KHÔNG gồm /auth/logout và /auth/logout-all: backend đặt chúng SAU AuthMiddleware, nên
//     401 ở đây đúng là access token hết hạn (15 phút). Bỏ refresh thì logout thất bại, refresh
//     token (cookie `rfToken`, sống 7 ngày) không bị thu hồi và người dùng sau trên máy dùng chung
//     vào lại được phiên cũ (review PR #33, BLOCKER).
//  2. Store đã biết phiên là `anonymous` (khách, hoặc refresh vừa thất bại): không có refresh
//     token hợp lệ để dùng. `checking` (bootstrap đang gọi /auth/me) vẫn được refresh.
const CREDENTIAL_AUTH_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/register/request",
  "/auth/refresh-token",
  "/auth/reset-password",
  "/auth/reset-password/request",
  "/auth/select-role",
]);

function normalizeRequestPath(url: string | undefined): string {
  if (!url) return "";
  // `url` của axios là tương đối theo baseURL ("/auth/login"), có thể kèm query string.
  const path = url.split("?")[0].replace(/^https?:\/\/[^/]+/, "").replace(/^\/api(?=\/)/, "");
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

export function shouldAttemptRefresh(url: string | undefined): boolean {
  if (CREDENTIAL_AUTH_PATHS.has(normalizeRequestPath(url))) return false;
  if (useAuthStore.getState().sessionStatus === "anonymous") return false;
  return true;
}

function readRetryAfterSeconds(
  data: ErrorResponseBody | undefined,
  headers: Record<string, unknown> | undefined
): number | undefined {
  const fromBody = Number(data?.retry_after);
  if (Number.isFinite(fromBody) && fromBody > 0) return Math.ceil(fromBody);
  const fromHeader = Number(headers?.["retry-after"]);
  if (Number.isFinite(fromHeader) && fromHeader > 0) return Math.ceil(fromHeader);
  return undefined;
}

/**
 * Gắn `message` của body (câu backend viết cho người dùng) vào lỗi, tách khỏi `.message` của lỗi (vẫn ưu tiên `error` như
 * cũ vì nhiều nơi so khớp câu tiếng Anh ở đó). getErrorMessage dùng nó khi câu ở `error` không có bản dịch.
 */
function withServerMessage<E extends ApiError>(err: E, data: ErrorResponseBody | undefined): E {
  if (typeof data?.message === "string" && data.message.trim()) err.serverMessage = data.message.trim();
  return err;
}

// ─── Response interceptor: 401 → refresh → retry ───────────────────────────

// Review PR #25 (item 3 — MAJOR): `error`/`message` từ backend CHỈ an toàn
// hiển thị thẳng cho người dùng khi lỗi là do CHÍNH request đó (4xx — sai
// input, thiếu quyền, không tồn tại…). Với 5xx (lỗi server) hoặc mất mạng,
// message backend trả về CÓ THỂ là lỗi kỹ thuật nội bộ (stack trace rút gọn,
// tên bảng SQL, panic message…) — không được lộ ra UI. Dùng đúng 1 thông báo
// chung tiếng Việt cho cả 2 trường hợp này.
const GENERIC_SERVER_ERROR_MESSAGE = "Có lỗi xảy ra, vui lòng thử lại";

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<ErrorResponseBody>) => {
    if (!error.response) throw new NetworkError();

    const original = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    const { status, data, headers } = error.response;

    // 401 → thử refresh 1 lần (trừ các trường hợp refresh vô ích, xem shouldAttemptRefresh)
    if (status === 401 && !original._retry && shouldAttemptRefresh(original.url)) {
      original._retry = true;

      try {
        // Deduplicate: nhiều request 401 cùng lúc chỉ gọi refresh 1 lần
        await refreshSession();

        // Refresh thành công — retry request gốc (cookies mới đã được set)
        return api(original);
      } catch (refreshError) {
        // QA-B-01 / QA-C-02: refresh bị timeout/huỷ/5xx/429 thì server CHƯA nói refresh token hỏng.
        // Trước đây nhánh này vẫn xoá "auth-storage" + phát session-expired → người dùng bị đá về
        // /login dù cookie còn hạn. Giờ ném lỗi tạm thời (bootstrap sẽ giữ phiên và thử lại).
        if (classifyRefreshFailure(refreshError) === "transient") {
          const refreshStatus = axios.isAxiosError(refreshError) ? refreshError.response?.status : undefined;
          if (refreshStatus === undefined) throw new NetworkError();
          // Giữ thời gian chờ backend trả về để bootstrap không thử lại khi còn bị chặn.
          if (refreshStatus === 429 && axios.isAxiosError<ErrorResponseBody>(refreshError)) {
            throw new RateLimitError(
              readRetryAfterSeconds(
                refreshError.response?.data,
                refreshError.response?.headers as Record<string, unknown> | undefined
              )
            );
          }
          throw new ApiError(refreshStatus, "REFRESH_UNAVAILABLE", GENERIC_SERVER_ERROR_MESSAGE);
        }
        // Refresh bị server từ chối — phát tín hiệu để bootstrap xoá session authority. Không tự
        // chuyển public route sang login; RoleGuard sẽ điều hướng khi surface cần bảo vệ.
        if (typeof window !== "undefined") {
          try {
            localStorage.removeItem("auth-storage");
          } catch {
            /* ignore */
          }
          window.dispatchEvent(new Event("fortex:auth-session-expired"));
        }
        throw withServerMessage(new AuthError(extractErrorMessage(data, "Authentication required"), data?.code), data);
      }
    }

    // Normalize errors
    switch (status) {
      case 401:
        throw withServerMessage(new AuthError(extractErrorMessage(data, "Authentication required"), data?.code), data);
      case 403:
        // Phí sàn hết hạn: báo khung giảng viên / tổ chức chuyển về trang Phí sàn (lỗi vẫn ném cho nơi gọi).
        if (data?.code === PLATFORM_FEE_EXPIRED_CODE && typeof window !== "undefined") {
          const raw = data as unknown as Record<string, unknown>;
          window.dispatchEvent(
            new CustomEvent<PlatformFeeExpiredDetail>(PLATFORM_FEE_EXPIRED_EVENT, {
              detail: {
                ownerType: raw.owner_type === "TEACHER" || raw.owner_type === "ORG" ? raw.owner_type : null,
                paidUntil: typeof raw.paid_until === "string" ? raw.paid_until : null,
              },
            })
          );
        }
        throw withServerMessage(new ForbiddenError(extractErrorMessage(data, "Insufficient permissions"), data?.code), data);
      case 404:
        throw withServerMessage(new NotFoundError(extractErrorMessage(data, "Resource not found")), data);
      case 422:
        // 422 nghiệp vụ của backend luôn có `code` (COURSE_EMPTY, COURSE_LESSON_NO_CONTENT...):
        // giữ code/message/payload để nơi gọi dịch được. 422 không code = lỗi validate field như cũ.
        throw withServerMessage(
          new ValidationError(
            data?.details ?? {},
            data?.code
              ? {
                  code: data.code,
                  message: extractErrorMessage(data, "Validation failed"),
                  payload: data as Record<string, unknown>,
                }
              : undefined
          ),
          data
        );
      case 429:
        // 429 có `code` nghiệp vụ (vd. ERR_INVITATION_DAILY_LIMIT) giữ code + câu của backend; limiter thuần không có code.
        throw new RateLimitError(
          readRetryAfterSeconds(data, headers as Record<string, unknown> | undefined),
          typeof data?.code === "string" && data.code
            ? { code: data.code, message: typeof data.message === "string" && HAS_VIETNAMESE_DIACRITICS.test(data.message) ? data.message : undefined }
            : undefined
        );
      default: {
        // 4xx chưa được case riêng ở trên (400, 405, 409, 410…) — vẫn là lỗi
        // do request, an toàn hiển thị chi tiết backend. 5xx (và mọi status
        // khác nằm ngoài dải 4xx) → CHỈ thông báo chung, không đọc data?.error
        // /data?.message (xem GENERIC_SERVER_ERROR_MESSAGE).
        const isClientError = status >= 400 && status < 500;
        throw withServerMessage(
          new ApiError(
            status,
            data?.code ?? "UNKNOWN",
            isClientError || isUserFacingServerErrorCode(data?.code)
              ? extractErrorMessage(data, "Something went wrong")
              : GENERIC_SERVER_ERROR_MESSAGE,
            undefined,
            // 5xx có mã viết cho người dùng (vd. 503 ERR_LIVE_UNAVAILABLE) giữ body để đọc `reason` (thiếu cấu hình hay không kết nối được).
            (isClientError || isUserFacingServerErrorCode(data?.code)) && data && typeof data === "object"
              ? (data as Record<string, unknown>)
              : undefined
          ),
          data
        );
      }
    }
  }
);

// ─── Convenience wrapper (unwrap response.data) ─────────────────────────────

export const apiClient = {
  get: <T>(url: string, config?: object) => api.get<T>(url, config).then((r) => r.data),
  post: <T>(url: string, data?: unknown, config?: object) =>
    api.post<T>(url, data, config).then((r) => r.data),
  put: <T>(url: string, data?: unknown, config?: object) =>
    api.put<T>(url, data, config).then((r) => r.data),
  patch: <T>(url: string, data?: unknown, config?: object) =>
    api.patch<T>(url, data, config).then((r) => r.data),
  delete: <T>(url: string, config?: object) => api.delete<T>(url, config).then((r) => r.data),
};
