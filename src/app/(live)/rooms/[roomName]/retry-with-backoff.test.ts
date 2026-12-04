import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MeetApiError } from "@/lib/meet/api";
import { isRetryableError, retryWithBackoff, RetryAbortedError } from "./retry-with-backoff";

describe("retryWithBackoff", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("thành công ngay lần đầu thì không chờ", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(retryWithBackoff(fn, { delaysMs: [1000, 2000, 4000], signal: new AbortController().signal })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("lỗi rồi thử lại theo giãn cách 1s, 2s cho tới khi thành công", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("net")).mockRejectedValueOnce(new Error("net")).mockResolvedValue("ok");
    const p = retryWithBackoff(fn, { delaysMs: [1000, 2000, 4000], signal: new AbortController().signal });

    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(fn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(fn).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(fn).toHaveBeenCalledTimes(3);
    await expect(p).resolves.toBe("ok");
  });

  it("hết lượt (1 + số giãn cách) thì reject lỗi cuối", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("down"));
    const p = retryWithBackoff(fn, { delaysMs: [1000, 2000, 4000], signal: new AbortController().signal });
    const settled = expect(p).rejects.toThrow("down");
    await vi.advanceTimersByTimeAsync(7000);
    await settled;
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it("huỷ trong lúc chờ thì dừng, reject RetryAbortedError, không gọi thêm", async () => {
    const controller = new AbortController();
    const fn = vi.fn().mockRejectedValue(new Error("net"));
    const p = retryWithBackoff(fn, { delaysMs: [1000, 2000], signal: controller.signal });
    const settled = expect(p).rejects.toBeInstanceOf(RetryAbortedError);
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    await settled;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("403/404 không thử lại", async () => {
    const fn = vi.fn().mockRejectedValue(new MeetApiError(403, "forbidden"));
    await expect(retryWithBackoff(fn, { delaysMs: [1000], signal: new AbortController().signal })).rejects.toBeInstanceOf(MeetApiError);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("isRetryableError", () => {
  it("5xx, 408, 429 và lỗi mạng thì thử lại; 4xx khác thì không", () => {
    expect(isRetryableError(new MeetApiError(502, "bad gateway"))).toBe(true);
    expect(isRetryableError(new MeetApiError(408, "timeout"))).toBe(true);
    expect(isRetryableError(new MeetApiError(429, "rate"))).toBe(true);
    expect(isRetryableError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isRetryableError(new MeetApiError(404, "not found"))).toBe(false);
    expect(isRetryableError(new MeetApiError(403, "forbidden"))).toBe(false);
  });
});
