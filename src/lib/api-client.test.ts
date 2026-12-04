import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { api, refreshSession, suppressRoleChangedEvent } from "./api-client";
import { ApiError, NetworkError, RateLimitError, ValidationError } from "./errors";

function unauthorized(config: InternalAxiosRequestConfig) {
  return new AxiosError("unauthorized", "ERR_BAD_REQUEST", config, undefined, {
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    config,
    data: { message: "expired" },
  });
}

function errorResponse(config: InternalAxiosRequestConfig, status: number, data: unknown) {
  return new AxiosError("request failed", "ERR_BAD_REQUEST", config, undefined, {
    status,
    statusText: String(status),
    headers: {},
    config,
    data,
  });
}

describe("API cookie refresh boundary", () => {
  it("shares one pending refresh with the live classroom", async () => {
    let release!: (value: { data: object }) => void;
    const refresh = vi.spyOn(axios, "post").mockImplementation(() => new Promise(resolve => { release = resolve; }));
    const first = refreshSession();
    const second = refreshSession();
    expect(refresh).toHaveBeenCalledTimes(1);
    release({ data: {} });
    await Promise.all([first, second]);
  });

  it("attempts refresh at most once for the original request", async () => {
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });
    let requestAttempts = 0;

    await expect(
      api.get("/protected", {
        adapter: async (config) => {
          requestAttempts += 1;
          throw unauthorized(config);
        },
      })
    ).rejects.toMatchObject({ status: 401 });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(requestAttempts).toBe(2);
  });

  it("signals expiry without forcing a public-route navigation", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh failed"));
    const expired = vi.fn();
    window.addEventListener("fortex:auth-session-expired", expired);
    const originalPath = window.location.pathname;

    await expect(
      api.get("/protected", {
        adapter: async (config) => {
          throw unauthorized(config);
        },
      })
    ).rejects.toMatchObject({ status: 401 });

    expect(expired).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe(originalPath);
    window.removeEventListener("fortex:auth-session-expired", expired);
  });
});

// QA-B-01 / QA-C-02 (261110): refresh-token bị timeout/huỷ/5xx thì server chưa nói refresh token
// hỏng — không được xoá "auth-storage" hay phát session-expired (đá người dùng về /login).
describe("API refresh thất bại tạm thời — giữ phiên (QA-B-01)", () => {
  afterEach(() => vi.restoreAllMocks());

  async function callProtectedWithRefreshError(refreshError: unknown) {
    vi.spyOn(axios, "post").mockRejectedValue(refreshError);
    useAuthStore.setState({ sessionStatus: "checking" });
    window.localStorage.setItem("auth-storage", '{"state":{"user":{"id":"u1"}}}');
    const expired = vi.fn();
    window.addEventListener("fortex:auth-session-expired", expired);
    const result = api
      .get("/auth/me", { adapter: async (config) => { throw unauthorized(config); } })
      .catch((e: unknown) => e);
    const error = await result;
    window.removeEventListener("fortex:auth-session-expired", expired);
    return { error, expired };
  }

  it("refresh timeout (không có response) -> NetworkError, giữ auth-storage, KHÔNG phát session-expired", async () => {
    const { error, expired } = await callProtectedWithRefreshError(
      new AxiosError("timeout of 10000ms exceeded", "ECONNABORTED", { headers: {} } as InternalAxiosRequestConfig)
    );
    expect(error).toBeInstanceOf(NetworkError);
    expect(expired).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("auth-storage")).not.toBeNull();
  });

  it("refresh 503 -> ApiError 503 (tạm thời), KHÔNG phát session-expired", async () => {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    const { error, expired } = await callProtectedWithRefreshError(errorResponse(config, 503, {}));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 503 });
    expect(expired).not.toHaveBeenCalled();
  });

  // 261111: trước đây ném RateLimitError() rỗng, bootstrap không biết phải chờ bao lâu nên thử lại dồn dập.
  it("refresh 429 -> RateLimitError mang retry_after của body, KHÔNG phát session-expired", async () => {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    const { error, expired } = await callProtectedWithRefreshError(
      errorResponse(config, 429, { error: "Too many authentication attempts", retry_after: 42 })
    );
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).retryAfter).toBe(42);
    expect(expired).not.toHaveBeenCalled();
  });

  it("refresh 429 chỉ có header Retry-After -> vẫn đọc được thời gian chờ", async () => {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    const refreshError = new AxiosError("too many", "ERR_BAD_REQUEST", config, undefined, {
      status: 429,
      statusText: "429",
      headers: { "retry-after": "17" },
      config,
      data: {},
    });
    const { error } = await callProtectedWithRefreshError(refreshError);
    expect((error as RateLimitError).retryAfter).toBe(17);
  });

  it("refresh 401 (refresh token bị từ chối) -> vẫn phát session-expired và xoá auth-storage", async () => {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    const { error, expired } = await callProtectedWithRefreshError(errorResponse(config, 401, {}));
    expect(error).toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem("auth-storage")).toBeNull();
  });
});

// Phase 3 (contract mục C): admin duyệt hồ sơ giảng viên → token cũ 401 ROLE_CHANGED, refresh
// thành công kèm role_changed + active_role. Interceptor phải phát fortex:auth-role-changed để
// AuthBootstrap chuyển vai trò — và TUYỆT ĐỐI không phát khi refresh thường (sẽ đá người dùng
// sang trang chủ vai trò mỗi 15 phút token hết hạn).
describe("API refresh — role_changed (Phase 3)", () => {
  function roleChangedResponse(config: InternalAxiosRequestConfig) {
    return new AxiosError("role changed", "ERR_BAD_REQUEST", config, undefined, {
      status: 401,
      statusText: "Unauthorized",
      headers: {},
      config,
      data: { message: "Role changed", code: "ROLE_CHANGED", error: "Please refresh token" },
    });
  }

  it("refresh trả role_changed=true -> phát fortex:auth-role-changed kèm activeRole mới, retry request", async () => {
    vi.spyOn(axios, "post").mockResolvedValue({
      data: {
        message: "Refresh token successfully",
        data: { access_token: "a", refresh_token: "r", role_changed: true, active_role: "TEACHER" },
      },
    });
    const onRoleChanged = vi.fn();
    window.addEventListener("fortex:auth-role-changed", onRoleChanged);
    let attempts = 0;

    const res = await api.get("/teacher-profiles/me", {
      adapter: async (config) => {
        attempts += 1;
        if (attempts === 1) throw roleChangedResponse(config);
        return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
      },
    });

    window.removeEventListener("fortex:auth-role-changed", onRoleChanged);
    expect(res.data).toEqual({ ok: true });
    expect(onRoleChanged).toHaveBeenCalledTimes(1);
    const event = onRoleChanged.mock.calls[0][0] as CustomEvent<{ activeRole: string | null }>;
    expect(event.detail).toEqual({ activeRole: "TEACHER" });
  });

  it("GD0 W0d: đang suppressRoleChangedEvent thì refresh role_changed KHÔNG phát event; nhả (đã xử lý) xong phát lại bình thường", async () => {
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { message: "ok", data: { access_token: "a", refresh_token: "r", role_changed: true, active_role: "TEACHER" } },
    });
    const onRoleChanged = vi.fn();
    window.addEventListener("fortex:auth-role-changed", onRoleChanged);

    const release = suppressRoleChangedEvent();
    await refreshSession();
    expect(onRoleChanged).not.toHaveBeenCalled();
    release({ handled: true });
    release(); // gọi lại vô hại, không làm lệch bộ đếm và không phát bù
    await refreshSession();

    window.removeEventListener("fortex:auth-role-changed", onRoleChanged);
    expect(onRoleChanged).toHaveBeenCalledTimes(1);
  });

  it("GD0 W0d: role_changed bị nuốt lúc chặn được phát bù khi release() (luồng cục bộ không tự xử lý); release({handled}) thì bỏ", async () => {
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { message: "ok", data: { access_token: "a", refresh_token: "r", role_changed: true, active_role: "ORG_ADMIN" } },
    });
    const onRoleChanged = vi.fn();
    window.addEventListener("fortex:auth-role-changed", onRoleChanged);

    const releaseUnhandled = suppressRoleChangedEvent();
    await refreshSession();
    expect(onRoleChanged).not.toHaveBeenCalled();
    releaseUnhandled();
    expect(onRoleChanged).toHaveBeenCalledTimes(1);
    expect((onRoleChanged.mock.calls[0][0] as CustomEvent).detail).toEqual({ activeRole: "ORG_ADMIN" });

    const releaseHandled = suppressRoleChangedEvent();
    await refreshSession();
    releaseHandled({ handled: true });
    expect(onRoleChanged).toHaveBeenCalledTimes(1);

    // Bỏ rồi thì không phát bù ở lần nhả sau.
    const releaseEmpty = suppressRoleChangedEvent();
    releaseEmpty();
    window.removeEventListener("fortex:auth-role-changed", onRoleChanged);
    expect(onRoleChanged).toHaveBeenCalledTimes(1);
  });

  it("refresh thường (không có role_changed) -> KHÔNG phát event", async () => {
    vi.spyOn(axios, "post").mockResolvedValue({
      data: { message: "Refresh token successfully", data: { access_token: "a", refresh_token: "r" } },
    });
    const onRoleChanged = vi.fn();
    window.addEventListener("fortex:auth-role-changed", onRoleChanged);
    let attempts = 0;

    await api.get("/protected", {
      adapter: async (config) => {
        attempts += 1;
        if (attempts === 1) throw unauthorized(config);
        return { data: {}, status: 200, statusText: "OK", headers: {}, config };
      },
    });

    window.removeEventListener("fortex:auth-role-changed", onRoleChanged);
    expect(attempts).toBe(2);
    expect(onRoleChanged).not.toHaveBeenCalled();
  });
});

// Review đối kháng (plans/reports/review-260928-users-pr72-pr28.md, finding #5 MAJOR): trước
// đây mọi lỗi 401 bị gán CỨNG error.code="AUTH_ERROR", bỏ qua data.code thật mà backend trả
// (vd. "ACCOUNT_LOCKED") — buộc nơi tiêu thụ (use-auth.ts, auth-session.ts) phải so sánh
// NGUYÊN VĂN chuỗi message tiếng Việt, dễ vỡ nếu backend đổi câu chữ. 2 test dưới khoá lại
// hành vi ĐÚNG: error.code phải PHẢN ÁNH data.code thật từ response.
function lockedResponse(config: InternalAxiosRequestConfig) {
  return new AxiosError("locked", "ERR_BAD_REQUEST", config, undefined, {
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    config,
    // Khớp NGUYÊN VĂN body thật của backend (internal/middleware/auth_middleware.go, nhánh
    // ACCOUNT_LOCKED) — kể cả field `error` tiếng Anh mà extractErrorMessage ưu tiên đọc.
    data: { message: "Tài khoản đã bị khoá", code: "ACCOUNT_LOCKED", error: "Please login again" },
  });
}

describe("API 401 error.code — giữ nguyên code thật từ backend", () => {
  it("data.code=ACCOUNT_LOCKED (refresh cũng thất bại) -> error.code=ACCOUNT_LOCKED, KHÔNG hardcode AUTH_ERROR", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh failed"));

    await expect(
      api.get("/protected", {
        adapter: async (config) => {
          throw lockedResponse(config);
        },
      })
    ).rejects.toMatchObject({ status: 401, code: "ACCOUNT_LOCKED" });
  });

  it("401 không có data.code (vd. token hết hạn thường) -> fallback error.code=AUTH_ERROR", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(new Error("refresh failed"));

    await expect(
      api.get("/protected", {
        adapter: async (config) => {
          throw unauthorized(config); // data: { message: "expired" }, không có code
        },
      })
    ).rejects.toMatchObject({ status: 401, code: "AUTH_ERROR" });
  });

  // Nhánh thứ 2 ném AuthError: `case 401` trong switch — chỉ chạy khi request đã `_retry`
  // (refresh THÀNH CÔNG nhưng request gửi lại vẫn 401). Test đột biến lúc merge main vào #28
  // cho thấy bỏ `data?.code` riêng ở nhánh này thì 2 test trên vẫn xanh — test này khoá lại.
  it("refresh thành công nhưng retry vẫn 401 ACCOUNT_LOCKED (case 401 trong switch) -> error.code=ACCOUNT_LOCKED", async () => {
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });
    let requestAttempts = 0;

    await expect(
      api.get("/protected", {
        adapter: async (config) => {
          requestAttempts += 1;
          throw lockedResponse(config);
        },
      })
    ).rejects.toMatchObject({ status: 401, code: "ACCOUNT_LOCKED" });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(requestAttempts).toBe(2);
  });
});

// Review PR #25 (item 3, MAJOR): extractErrorMessage có thể lộ lỗi kỹ thuật
// backend (SQL/panic message) khi status không phải 4xx — chỉ 4xx (lỗi do
// chính request) mới được hiển thị chi tiết `error`/`message` backend trả về;
// 5xx và mất mạng PHẢI luôn là thông báo chung tiếng Việt.
describe("extractErrorMessage — chỉ lộ chi tiết backend khi 4xx", () => {
  it("400 (chưa case riêng, vẫn là 4xx) -> hiện đúng chi tiết backend trả về", async () => {
    await expect(
      api.get("/orders", {
        adapter: async (config) =>
          Promise.reject(errorResponse(config, 400, { error: "coupon_code đã hết hạn" })),
      })
    ).rejects.toMatchObject({ message: "coupon_code đã hết hạn" });
  });

  it("400 validate từng field: hiện câu lỗi của field đầu tiên thay vì nhãn chung 'Validation failed' (QA hồi quy A-09)", async () => {
    await expect(
      api.put("/auth/me", { username: "a@b" }, {
        adapter: async (config) =>
          Promise.reject(
            errorResponse(config, 400, {
              message: "Validation failed",
              errors: [
                { field: "username", tag: "user_name", message: "Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới (_)" },
                { field: "full_name", tag: "min", message: "full_name must be at least 2 characters" },
              ],
            })
          ),
      })
    ).rejects.toMatchObject({ message: "Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới (_)" });
  });

  it("400 có errors[] rỗng/không đúng dạng -> rơi về message như cũ", async () => {
    for (const errors of [[], {}, "x", [null, { message: 5 }]]) {
      await expect(
        api.put("/auth/me", {}, {
          adapter: async (config) =>
            Promise.reject(errorResponse(config, 400, { message: "Validation failed", errors })),
        })
      ).rejects.toMatchObject({ message: "Validation failed" });
    }
  });

  it("404 (đã case riêng, vẫn 4xx) -> hiện đúng chi tiết backend trả về", async () => {
    await expect(
      api.get("/orders/does-not-exist", {
        adapter: async (config) =>
          Promise.reject(errorResponse(config, 404, { message: "order không tồn tại" })),
      })
    ).rejects.toMatchObject({ message: "order không tồn tại" });
  });

  it("500 -> KHÔNG lộ message/error kỹ thuật của backend, chỉ thông báo chung", async () => {
    const rejection = api.get("/orders", {
      adapter: async (config) =>
        Promise.reject(
          errorResponse(config, 500, {
            error: "pq: duplicate key value violates unique constraint \"orders_pkey\"",
          })
        ),
    });

    await expect(rejection).rejects.toBeInstanceOf(ApiError);
    await expect(rejection).rejects.toMatchObject({
      status: 500,
      message: "Có lỗi xảy ra, vui lòng thử lại",
    });
    await expect(rejection).rejects.not.toMatchObject({
      message: expect.stringContaining("duplicate key"),
    });
  });

  it("502/503 (5xx khác) -> cũng chỉ thông báo chung, không lộ backend", async () => {
    await expect(
      api.get("/orders", {
        adapter: async (config) =>
          Promise.reject(errorResponse(config, 503, { message: "upstream connect error" })),
      })
    ).rejects.toMatchObject({ status: 503, message: "Có lỗi xảy ra, vui lòng thử lại" });
  });

  it("503 ERR_LIVE_UNAVAILABLE: giữ câu tiếng Việt và body (để đọc reason), 5xx khác vẫn không có body", async () => {
    const body = { code: "ERR_LIVE_UNAVAILABLE", reason: "LIVEKIT_UNREACHABLE", message: "Dịch vụ học trực tuyến hiện chưa sẵn sàng." };
    await expect(
      api.post("/livestream/x/start", undefined, {
        adapter: async (config) => Promise.reject(errorResponse(config, 503, body)),
      })
    ).rejects.toMatchObject({ status: 503, code: "ERR_LIVE_UNAVAILABLE", message: body.message, responseBody: body });
    await expect(
      api.get("/orders", {
        adapter: async (config) => Promise.reject(errorResponse(config, 503, { message: "upstream connect error" })),
      })
    ).rejects.toMatchObject({ responseBody: undefined });
  });

  it("mất mạng (không có response) -> NetworkError với thông báo chung tiếng Việt", async () => {
    const rejection = api.get("/orders", {
      adapter: async () => Promise.reject(new AxiosError("Network Error", "ERR_NETWORK")),
    });

    await expect(rejection).rejects.toBeInstanceOf(NetworkError);
    await expect(rejection).rejects.toMatchObject({ message: "Có lỗi xảy ra, vui lòng thử lại" });
  });
});

// C2 (QA khách 260928, P2): mọi 401 đều gọi POST /auth/refresh-token, kể cả sai mật khẩu. Hồi đó refresh
// còn dùng chung bucket với /auth/login nên 429 ở lần gõ sai thứ 4; từ backend #69 refresh-token có bucket
// riêng 30/phút/IP. Khoá lại vì đó vẫn là request thừa: request xác thực và phiên `anonymous` KHÔNG refresh.
describe("API 401 — không gọi refresh khi vô ích (C2)", () => {
  afterEach(() => {
    useAuthStore.setState({ sessionStatus: "checking", isAuthenticated: false });
  });

  it("401 ở POST /auth/login (sai mật khẩu) -> KHÔNG gọi refresh, KHÔNG phát session-expired", async () => {
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });
    const expired = vi.fn();
    window.addEventListener("fortex:auth-session-expired", expired);
    let attempts = 0;

    await expect(
      api.post(
        "/auth/login",
        { email: "a@b.c", password: "wrong" },
        {
          adapter: async (config) => {
            attempts += 1;
            throw errorResponse(config, 401, { error: "invalid email or password" });
          },
        }
      )
    ).rejects.toMatchObject({ status: 401 });

    window.removeEventListener("fortex:auth-session-expired", expired);
    expect(refresh).not.toHaveBeenCalled();
    expect(expired).not.toHaveBeenCalled();
    expect(attempts).toBe(1);
  });

  it("khách (sessionStatus=anonymous) gặp 401 -> KHÔNG gọi refresh", async () => {
    useAuthStore.setState({ sessionStatus: "anonymous", isAuthenticated: false });
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });

    await expect(
      api.get("/lessons/abc/contents", {
        adapter: async (config) => {
          throw unauthorized(config);
        },
      })
    ).rejects.toMatchObject({ status: 401 });

    expect(refresh).not.toHaveBeenCalled();
  });

  it("GET /auth/me (khôi phục phiên, không phải bước gửi mật khẩu) VẪN được refresh", async () => {
    useAuthStore.setState({ sessionStatus: "checking", isAuthenticated: false });
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });
    let attempts = 0;

    const res = await api.get("/auth/me", {
      adapter: async (config) => {
        attempts += 1;
        if (attempts === 1) throw unauthorized(config);
        return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
      },
    });

    expect(res.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  // Review PR #33 (BLOCKER): /auth/logout nằm sau AuthMiddleware. Access token hết hạn mà không
  // refresh thì logout thất bại, refresh token 7 ngày vẫn sống → người sau vào lại phiên cũ.
  it.each(["/auth/logout", "/auth/logout-all"])(
    "401 ở POST %s (access token hết hạn) -> refresh rồi gửi lại logout",
    async (path) => {
      useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true });
      const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });
      let attempts = 0;

      const res = await api.post(path, undefined, {
        adapter: async (config) => {
          attempts += 1;
          if (attempts === 1) throw unauthorized(config);
          return { data: { ok: true }, status: 200, statusText: "OK", headers: {}, config };
        },
      });

      expect(res.data).toEqual({ ok: true });
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(attempts).toBe(2);
    }
  );
});

// C5 (QA admin A-P3-1): 429 không kèm số giây chờ dù backend có trả `retry_after`.
describe("API 429 — đọc retry_after (C5)", () => {
  it("body retry_after=37 -> RateLimitError.retryAfter=37, message tiếng Việt kèm số giây", async () => {
    const rejection = api.post("/auth/login", {}, {
      adapter: async (config) =>
        Promise.reject(errorResponse(config, 429, { error: "Too many requests", retry_after: 37 })),
    });

    await expect(rejection).rejects.toBeInstanceOf(RateLimitError);
    await expect(rejection).rejects.toMatchObject({
      retryAfter: 37,
      message: "Bạn thao tác quá nhiều lần, vui lòng thử lại sau 37 giây",
    });
  });
});

// Q11-PG-01 / Q11-STU-02: 429 mang `code` nghiệp vụ (hạn mức mời phụ huynh, khoá 24 giờ) không được bị dẹt về câu chung.
describe("API 429 — giữ code/message nghiệp vụ (Q11-PG-01)", () => {
  const LIMIT_MESSAGE = "Bạn đã đạt giới hạn gửi lời mời phụ huynh trong ngày. Vui lòng thử lại sau 24 giờ.";

  it("429 có code + message tiếng Việt -> RateLimitError mang đúng code và câu của backend", async () => {
    const rejection = api.post("/invitations/invite", {}, {
      adapter: async (config) =>
        Promise.reject(errorResponse(config, 429, { code: "ERR_INVITATION_DAILY_LIMIT", message: LIMIT_MESSAGE })),
    });

    await expect(rejection).rejects.toBeInstanceOf(RateLimitError);
    await expect(rejection).rejects.toMatchObject({
      status: 429,
      code: "ERR_INVITATION_DAILY_LIMIT",
      message: LIMIT_MESSAGE,
    });
  });

  it("429 có code nhưng message tiếng Anh -> giữ code, dùng câu chung tiếng Việt (không lộ tiếng Anh)", async () => {
    const rejection = api.post("/x", {}, {
      adapter: async (config) =>
        Promise.reject(errorResponse(config, 429, { code: "ERR_SOMETHING", message: "Too many requests", retry_after: 30 })),
    });

    await expect(rejection).rejects.toMatchObject({
      code: "ERR_SOMETHING",
      retryAfter: 30,
      message: "Bạn thao tác quá nhiều lần, vui lòng thử lại sau 30 giây",
    });
  });

  it("429 limiter thuần (không có code) -> code RATE_LIMIT và câu chung", async () => {
    const rejection = api.post("/x", {}, {
      adapter: async (config) => Promise.reject(errorResponse(config, 429, { error: "Too many requests" })),
    });

    await expect(rejection).rejects.toMatchObject({
      code: "RATE_LIMIT",
      message: "Bạn thao tác quá nhiều lần, vui lòng đợi một chút rồi thử lại",
    });
  });
});

// QA 261008 T6: 422 gửi-duyệt mang code nghiệp vụ + danh sách bài. Interceptor từng bỏ hết (chỉ giữ
// `details`), nên code/message/lessons không bao giờ tới UI.
describe("API 422 — giữ code/message/payload nghiệp vụ (T6)", () => {
  it("422 có code COURSE_LESSON_NO_CONTENT -> ValidationError mang đúng code, message và payload.lessons", async () => {
    const body = {
      code: "COURSE_LESSON_NO_CONTENT",
      message: "Every lesson must have content before submitting for review. Lessons without content: Bài 1",
      lessons: [{ id: "l1", title: "Bài 1" }],
    };
    const rejection = api.post("/courses/c1/submit-review", undefined, {
      adapter: async (config) => Promise.reject(errorResponse(config, 422, body)),
    });

    await expect(rejection).rejects.toBeInstanceOf(ValidationError);
    await expect(rejection).rejects.toMatchObject({
      status: 422,
      code: "COURSE_LESSON_NO_CONTENT",
      message: body.message,
      payload: { lessons: [{ id: "l1", title: "Bài 1" }] },
    });
  });

  it("422 validate field không code -> vẫn là ValidationError 'VALIDATION_ERROR' như cũ", async () => {
    const rejection = api.post("/x", {}, {
      adapter: async (config) => Promise.reject(errorResponse(config, 422, { details: { email: ["bad"] } })),
    });
    await expect(rejection).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: { email: ["bad"] },
    });
  });
});

// backend#149: 409 sinh buổi mang `skipped[]` trong body; giữ nguyên body (responseBody) cho nơi gọi. 5xx thì không.
describe("ApiError.responseBody", () => {
  const SKIPPED_409 = { code: "CONFLICT", message: "Buổi học bị trùng lịch", skipped: [{ date: "2031-03-03", reason: "duplicate" }] };

  it("4xx: giữ body lỗi trong responseBody", async () => {
    const error = await api
      .post("/classes/c1/sessions/generate", {}, { adapter: async (config) => { throw errorResponse(config, 409, SKIPPED_409); } })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).responseBody).toEqual(SKIPPED_409);
  });

  it("5xx: không lộ body", async () => {
    const error = await api
      .get("/x", { adapter: async (config) => { throw errorResponse(config, 500, { message: "pq: secret" }); } })
      .catch((e: unknown) => e);
    expect((error as ApiError).responseBody).toBeUndefined();
  });
});
