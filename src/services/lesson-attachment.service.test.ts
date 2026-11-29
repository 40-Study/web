/** §4.4b: GET đọc data.items, POST multipart field `file`, DELETE theo id; câu lỗi tiếng Việt. */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { ApiError } from "@/lib/errors";
import {
  attachmentErrorMessage,
  hasAllowedAttachmentExtension,
  lessonAttachmentService,
} from "./lesson-attachment.service";

const ITEM = {
  id: "a-1",
  file_name: "de-cuong.pdf",
  file_size: 12345,
  mime_type: "application/pdf",
  url: "https://minio/x?sig=1",
  url_expires_at: "2026-11-29T10:15:00Z",
  created_at: "2026-11-29T10:00:00Z",
};

describe("lessonAttachmentService", () => {
  beforeEach(() => resetMockApi());

  it("list đọc data.items; items null → mảng rỗng", async () => {
    mockApi.get.mockResolvedValueOnce(envelope({ items: [ITEM] }));
    await expect(lessonAttachmentService.list("l-1")).resolves.toEqual([ITEM]);
    expect(mockApi.get).toHaveBeenCalledWith("/lessons/l-1/attachments");

    mockApi.get.mockResolvedValueOnce(envelope({ items: null }));
    await expect(lessonAttachmentService.list("l-1")).resolves.toEqual([]);
  });

  it("upload gửi FormData field `file`", async () => {
    mockApi.post.mockResolvedValue(envelope(ITEM));
    const file = new File(["x"], "a.pdf", { type: "application/pdf" });
    await expect(lessonAttachmentService.upload("l-1", file)).resolves.toEqual(ITEM);
    const [url, body] = mockApi.post.mock.calls[0];
    expect(url).toBe("/lessons/l-1/attachments");
    expect((body as FormData).get("file")).toBe(file);
  });

  it("remove gọi DELETE đúng path", async () => {
    mockApi.delete.mockResolvedValue({ data: { message: "ok" } });
    await lessonAttachmentService.remove("l-1", "a-1");
    expect(mockApi.delete).toHaveBeenCalledWith("/lessons/l-1/attachments/a-1");
  });
});

describe("attachmentErrorMessage", () => {
  it("413 (kể cả body text, không code) → báo rõ giới hạn 4 MB", () => {
    expect(attachmentErrorMessage(new ApiError(413, "UNKNOWN", "Request Entity Too Large"))).toContain("4 MB");
  });
  it("loại tệp bị từ chối", () => {
    expect(attachmentErrorMessage(new ApiError(400, "ATTACHMENT_TYPE_NOT_ALLOWED", "x"))).toContain("không được hỗ trợ");
  });
  it("lỗi lạ → câu chung, không lộ message backend", () => {
    expect(attachmentErrorMessage(new Error("pq: relation"))).toBe("Có lỗi xảy ra, vui lòng thử lại.");
  });
});

describe("hasAllowedAttachmentExtension", () => {
  it.each([
    ["Bai-giang.PDF", true],
    ["anh.jpeg", true],
    ["cu.doc", false],
    ["trang.html", false],
  ])("%s → %s", (name, expected) => {
    expect(hasAllowedAttachmentExtension(name)).toBe(expected);
  });
});
