/**
 * POST /attachments/upload: multipart `file`, báo % tiến độ, giữ `code`/`reason`/`retry_after` của 429 (interceptor chung
 * sẽ đổi 429 thành RateLimitError và làm mất mã nghiệp vụ).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AxiosRequestConfig } from "axios";

vi.mock("@/lib/api-client", () => ({ api: { request: vi.fn() } }));

import { api } from "@/lib/api-client";
import { BusinessApiError } from "./business-request";
import { conversationService } from "./conversation.service";

const file = new File([new Uint8Array([1, 2])], "a.png", { type: "image/png" });

describe("conversationService.uploadAttachment", () => {
  beforeEach(() => vi.mocked(api.request).mockReset());

  it("gửi multipart tới /attachments/upload, báo tiến độ, trả upload đã bóc phong bì", async () => {
    vi.mocked(api.request).mockResolvedValue({ status: 201, data: { message: "ok", data: { upload_id: "u1" } }, headers: {} } as never);
    const progress = vi.fn();

    await expect(conversationService.uploadAttachment(file, progress)).resolves.toEqual({ upload_id: "u1" });

    const cfg = vi.mocked(api.request).mock.calls[0][0] as AxiosRequestConfig;
    expect(cfg).toMatchObject({ method: "POST", url: "/attachments/upload" });
    expect((cfg.data as FormData).get("file")).toBe(file);
    cfg.onUploadProgress?.({ loaded: 50, total: 200 } as never);
    expect(progress).toHaveBeenCalledWith(25);
  });

  it("429 hết hạn mức giữ code + reason; 429 tải quá nhanh giữ retry_after", async () => {
    vi.mocked(api.request).mockResolvedValueOnce({
      status: 429,
      data: { code: "ATTACHMENT_QUOTA_EXCEEDED", reason: "pending", limit: 20, message: "x" },
      headers: {},
    } as never);
    const quota = await conversationService.uploadAttachment(file).catch((e) => e);
    expect(quota).toBeInstanceOf(BusinessApiError);
    expect(quota).toMatchObject({ status: 429, code: "ATTACHMENT_QUOTA_EXCEEDED" });
    expect(quota.responseBody.reason).toBe("pending");

    vi.mocked(api.request).mockResolvedValueOnce({
      status: 429,
      data: { code: "ATTACHMENT_RATE_LIMITED", message: "x", retry_after: 12 },
      headers: {},
    } as never);
    await expect(conversationService.uploadAttachment(file)).rejects.toMatchObject({
      code: "ATTACHMENT_RATE_LIMITED",
      retryAfter: 12,
    });
  });

  it("truyền AbortSignal để huỷ được; deleteUpload gọi DELETE /attachments/:id", async () => {
    vi.mocked(api.request).mockResolvedValue({ status: 200, data: { message: "ok", data: null }, headers: {} } as never);
    const controller = new AbortController();
    await conversationService.uploadAttachment(file, undefined, controller.signal);
    expect((vi.mocked(api.request).mock.calls[0][0] as AxiosRequestConfig).signal).toBe(controller.signal);

    await conversationService.deleteUpload("u9");
    expect(vi.mocked(api.request).mock.calls[1][0]).toMatchObject({ method: "DELETE", url: "/attachments/u9" });
  });
});
