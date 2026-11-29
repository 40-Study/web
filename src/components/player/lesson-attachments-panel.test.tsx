/**
 * G29 học viên: danh sách tài liệu thật của bài; URL ký hết hạn → refetch rồi mở URL MỚI.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, screen, waitFor } from "@/test/utils";
import { ApiError } from "@/lib/errors";
import { lessonAttachmentService } from "@/services/lesson-attachment.service";
import { LessonAttachmentsPanel } from "./lesson-attachments-panel";
import { attachmentsRefetchDelayMs, isAttachmentUrlExpired } from "@/hooks/queries/use-lesson-attachments";

let list: ReturnType<typeof vi.spyOn>;

const item = (over: Partial<Record<string, unknown>> = {}) => ({
  id: "a-1",
  file_name: "de-cuong.pdf",
  file_size: 1536,
  mime_type: "application/pdf",
  url: "https://minio/old?sig=1",
  url_expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
  created_at: "2026-11-29T10:00:00Z",
  ...over,
});

describe("LessonAttachmentsPanel", () => {
  beforeEach(() => {
    list = vi.spyOn(lessonAttachmentService, "list");
  });

  it("hiện tên, loại, dung lượng và link tải", async () => {
    list.mockResolvedValue([item()]);
    renderWithProviders(<LessonAttachmentsPanel lessonId="l-1" />);
    const link = await screen.findByRole("link", { name: /de-cuong\.pdf/ });
    expect(link.getAttribute("href")).toBe("https://minio/old?sig=1");
    expect(screen.getByText(/PDF · 1,5 KB/)).toBeTruthy();
    expect(list).toHaveBeenCalledWith("l-1");
  });

  it("không có tài liệu → thông báo rỗng", async () => {
    list.mockResolvedValue([]);
    renderWithProviders(<LessonAttachmentsPanel lessonId="l-1" />);
    expect(await screen.findByText("Chưa có tài liệu học tập.")).toBeTruthy();
  });

  it("bài khoá (403) → nói rõ thay vì 'chưa có'", async () => {
    list.mockRejectedValue(new ApiError(403, "LESSON_LOCKED", "LESSON_LOCKED"));
    renderWithProviders(<LessonAttachmentsPanel lessonId="l-1" />);
    expect(await screen.findByText(/đang khoá/)).toBeTruthy();
  });

  it("URL đã hết hạn → refetch rồi mở URL mới, không mở link chết", async () => {
    list
      .mockResolvedValueOnce([item({ url_expires_at: new Date(Date.now() - 1000).toISOString() })])
      .mockResolvedValueOnce([item({ url: "https://minio/new?sig=2" })]);
    const open = vi.spyOn(window, "open").mockReturnValue({} as Window);
    renderWithProviders(<LessonAttachmentsPanel lessonId="l-1" />);

    await userEvent.click(await screen.findByRole("link", { name: /de-cuong\.pdf/ }));

    await waitFor(() => expect(open).toHaveBeenCalledWith("https://minio/new?sig=2", "_blank", "noopener,noreferrer"));
    expect(list).toHaveBeenCalledTimes(2);
  });
});

describe("hạn URL tài liệu", () => {
  const now = Date.parse("2026-11-29T10:00:00Z");
  it("refetch trước khi URL sớm nhất hết hạn 60s", () => {
    const items = [
      item({ url_expires_at: "2026-11-29T10:15:00Z" }),
      item({ id: "a-2", url_expires_at: "2026-11-29T10:10:00Z" }),
    ] as never;
    expect(attachmentsRefetchDelayMs(items, now)).toBe(9 * 60_000);
  });
  it("hạn rất xa → trần 14 phút (delay > 2^31 ms làm setTimeout bắn ngay, refetch liên tục)", () => {
    expect(attachmentsRefetchDelayMs([item({ url_expires_at: "2099-01-01T00:00:00Z" })] as never, now)).toBe(14 * 60_000);
  });
  it("không có tài liệu → không poll", () => {
    expect(attachmentsRefetchDelayMs([], now)).toBe(false);
  });
  it("còn dưới 30s là coi như hết hạn", () => {
    expect(isAttachmentUrlExpired(item({ url_expires_at: "2026-11-29T10:00:20Z" }) as never, now)).toBe(true);
    expect(isAttachmentUrlExpired(item({ url_expires_at: "2026-11-29T10:05:00Z" }) as never, now)).toBe(false);
  });
});
