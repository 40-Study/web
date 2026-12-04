import axios from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, MeetApiError, MeetNetworkError } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/**
 * I4 (review vòng 2 web PR #18): reviewer đã chứng minh bằng mutation — vô
 * hiệu hoá việc đọc `body.message` ở `request()`/`upload()` (thay bằng
 * `undefined`) mà 133 test vẫn xanh, tức KHÔNG có test nào phủ cơ chế mã 403.
 * Test này lấp đúng lỗ đó: `.code` phải đọc từ `message` của envelope
 * `{message, error}` mà backend trả cho nhóm livestream/chat/whiteboard
 * (issue #58 review vòng 2, §7.4), còn `.message` (property Error chuẩn) vẫn
 * ưu tiên `error.error` để không đổi UX chỗ khác.
 */
describe("MeetApiError (I4)", () => {
  it("uses the same-origin proxy and retries an unauthorized mutation once after refreshing", async () => {
    const refresh = vi.spyOn(axios, "post").mockResolvedValue({ data: {} });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ error: "expired" }) })
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ data: { id: "one-message" } }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(api.post("/chat/send", { message: "QA" })).resolves.toEqual({ data: { id: "one-message" } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/chat/send");
    expect(fetchMock.mock.calls[1][1].body).toBe(fetchMock.mock.calls[0][1].body);
  });

  it("429 giữ retry_after của body để báo thời gian chờ", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ error: "Too many requests, please try again later", retry_after: 37 }),
      })
    );
    await expect(api.post("/submissions/run-custom", {})).rejects.toMatchObject({ status: 429, retryAfter: 37 });
  });

  it("tách .code từ message của envelope 403, giữ .message = error gốc", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ message: "WHITEBOARD_LOCKED", error: "forbidden: whiteboard is locked" }),
      })
    );

    await expect(api.get("/whiteboard/x/snapshot")).rejects.toMatchObject({
      status: 403,
      code: "WHITEBOARD_LOCKED",
      message: "forbidden: whiteboard is locked",
    });
  });

  it("không có .code khi lỗi không phải nhóm 403 uy quyền (message rỗng)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: "internal error" }),
      })
    );

    await expect(api.get("/whatever")).rejects.toMatchObject({
      status: 500,
      code: undefined,
      message: "internal error",
    });
  });

  it("body không parse được JSON vẫn ném MeetApiError thay vì throw thô", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error("not json");
        },
      })
    );

    await expect(api.get("/whatever")).rejects.toBeInstanceOf(MeetApiError);
    await expect(api.get("/whatever")).rejects.toMatchObject({ message: "Unknown error" });
  });

  it("upload() cũng tách .code từ envelope giống request() (mutation ×2, dòng 43 và 65)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ message: "NOT_SESSION_MEMBER", error: "forbidden: not a session member" }),
      })
    );

    await expect(api.upload("/whiteboard/x/snapshot", new FormData())).rejects.toMatchObject({
      status: 403,
      code: "NOT_SESSION_MEMBER",
    });
  });

  it("giữ body.code (vd. CLASS_ARCHIVED) ở bodyCode, tách khỏi .code vốn là message của envelope", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ code: "CLASS_ARCHIVED", message: "Lớp đã lưu trữ" }),
      })
    );

    await expect(api.post("/submissions", {})).rejects.toMatchObject({
      status: 409,
      bodyCode: "CLASS_ARCHIVED",
      code: "Lớp đã lưu trữ",
    });
  });

  it("403: forbiddenCode đọc body.code trước (backend mới), rồi body.message (backend cũ)", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ message: "KICKED", error: "removed" }) })
      .mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ code: "KICKED", message: "KICKED", error: "removed" }) })
      .mockResolvedValueOnce({
        ok: false, status: 403,
        json: async () => ({ code: "NOT_SESSION_MEMBER", message: "Bạn không thuộc buổi học này.", error: "x" }),
      })
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ code: "CLASS_ARCHIVED", message: "Lớp đã lưu trữ" }) });
    vi.stubGlobal("fetch", fetchMock);
    await expect(api.get("/a")).rejects.toMatchObject({ forbiddenCode: "KICKED", code: "KICKED" });
    await expect(api.get("/b")).rejects.toMatchObject({ forbiddenCode: "KICKED" });
    await expect(api.post("/c")).rejects.toMatchObject({ forbiddenCode: "NOT_SESSION_MEMBER", code: "Bạn không thuộc buổi học này." });
    await expect(api.get("/d")).rejects.toMatchObject({ forbiddenCode: undefined, code: "Lớp đã lưu trữ" });
  });
});

describe("api.get — lỗi mạng và huỷ", () => {
  it("fetch reject (mất mạng) thành MeetNetworkError giữ lỗi gốc", async () => {
    const original = new TypeError("Failed to fetch");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(original));
    const err = await api.get("/livestream/s1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MeetNetworkError);
    expect((err as MeetNetworkError).cause).toBe(original);
  });

  it("truyền signal xuống fetch; huỷ thì ném AbortError gốc, không bọc thành lỗi mạng", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn((_url: string, init: RequestInit) => {
      expect(init.signal).toBe(controller.signal);
      return Promise.reject(new DOMException("aborted", "AbortError"));
    });
    vi.stubGlobal("fetch", fetchMock);
    controller.abort();
    const err = await api.get("/livestream/s1", { signal: controller.signal }).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(MeetNetworkError);
    expect((err as DOMException).name).toBe("AbortError");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
