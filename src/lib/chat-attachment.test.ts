import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/errors";
import { BusinessApiError } from "@/services/business-request";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  chatAttachmentErrorMessage,
  formatFileSize,
  isChatAttachmentError,
  isSignedUrlExpired,
  validateChatAttachment,
} from "./chat-attachment";

const file = (name: string, size: number) => new File([new Uint8Array(size)], name);

describe("validateChatAttachment", () => {
  it("nhận ảnh gif/webp và tài liệu, chặn loại lạ, tệp rỗng, quá 4 MB", () => {
    expect(validateChatAttachment(file("a.webp", 10))).toBeNull();
    expect(validateChatAttachment(file("B.PDF", 10))).toBeNull();
    expect(validateChatAttachment(file("x.svg", 10))).toMatch(/không được hỗ trợ/);
    expect(validateChatAttachment(file("a.png", 0))).toMatch(/rỗng/);
    expect(validateChatAttachment(file("a.png", MAX_CHAT_ATTACHMENT_BYTES + 1))).toMatch(/4 MB/);
  });
});

describe("chatAttachmentErrorMessage", () => {
  it("tải quá nhanh: nói rõ và kèm thời gian chờ", () => {
    const err = new BusinessApiError(429, "ATTACHMENT_RATE_LIMITED", "x", undefined, 42);
    expect(chatAttachmentErrorMessage(err)).toBe("Bạn tải tệp lên quá nhanh. Vui lòng thử lại sau 42 giây.");
  });

  it("hết hạn mức: phân biệt tệp chờ gửi và dung lượng 24 giờ theo reason", () => {
    const pending = new BusinessApiError(429, "ATTACHMENT_QUOTA_EXCEEDED", "x", undefined, undefined, { reason: "pending" });
    const daily = new BusinessApiError(429, "ATTACHMENT_QUOTA_EXCEEDED", "x", undefined, undefined, { reason: "daily_bytes" });
    expect(chatAttachmentErrorMessage(pending)).toMatch(/chưa gửi/);
    expect(chatAttachmentErrorMessage(daily)).toMatch(/24 giờ/);
  });

  it("413 (body text thuần của server) và lỗi lạ", () => {
    expect(chatAttachmentErrorMessage(new ApiError(413, "UNKNOWN", "Request Entity Too Large"))).toMatch(/4 MB/);
    expect(chatAttachmentErrorMessage(new Error("pq: boom"))).toBe("Không tải được tệp, vui lòng thử lại.");
  });

  it("isChatAttachmentError chỉ nhận lỗi thuộc tệp", () => {
    expect(isChatAttachmentError(new BusinessApiError(409, "ATTACHMENT_ALREADY_USED", "x"))).toBe(true);
    expect(isChatAttachmentError(new BusinessApiError(400, "TOO_MANY_ATTACHMENTS", "x"))).toBe(true);
    expect(isChatAttachmentError(new BusinessApiError(403, "ERR_CONVERSATION_BLOCKED", "x"))).toBe(false);
  });
});

describe("tiện ích", () => {
  it("formatFileSize", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(3 * 1024 * 1024)).toBe("3 MB");
    expect(formatFileSize(undefined)).toBe("");
  });

  it("isSignedUrlExpired: coi như hết hạn trước 10 giây, không có hạn thì còn hạn", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");
    expect(isSignedUrlExpired("2026-12-02T10:00:05Z", now)).toBe(true);
    expect(isSignedUrlExpired("2026-12-02T10:05:00Z", now)).toBe(false);
    expect(isSignedUrlExpired(undefined, now)).toBe(false);
  });
});
