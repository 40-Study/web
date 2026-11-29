/**
 * G29 phía GV: upload (multipart) + xoá; tệp > 4 MiB chặn ở client, 413 của server báo rõ.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderWithProviders, screen, waitFor } from "@/test/utils";
import { ApiError } from "@/lib/errors";

const svc = vi.hoisted(() => ({ list: vi.fn(), upload: vi.fn(), remove: vi.fn() }));
vi.mock("@/services/lesson-attachment.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/lesson-attachment.service")>();
  return { ...actual, lessonAttachmentService: svc };
});

import { LessonAttachmentsManager, validateAttachmentFile } from "./lesson-attachments-manager";

const ITEM = {
  id: "a-1",
  file_name: "slide.pptx",
  file_size: 2048,
  mime_type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  url: "https://minio/x?sig=1",
  url_expires_at: "2099-01-01T00:00:00Z",
  created_at: "2026-11-29T10:00:00Z",
};

function fileOf(name: string, bytes: number) {
  const file = new File(["x"], name);
  Object.defineProperty(file, "size", { value: bytes });
  return file;
}

describe("LessonAttachmentsManager", () => {
  beforeEach(() => {
    Object.values(svc).forEach((fn) => fn.mockReset());
    svc.list.mockResolvedValue([ITEM]);
  });

  it("upload tệp hợp lệ gửi đúng tệp rồi tải lại danh sách", async () => {
    svc.upload.mockResolvedValue(ITEM);
    renderWithProviders(<LessonAttachmentsManager lessonId="l-1" readOnly={false} />);
    await screen.findByText("slide.pptx");
    const file = fileOf("de-cuong.pdf", 1000);

    await userEvent.upload(screen.getByTestId("attachment-file-input"), file);

    await waitFor(() => expect(svc.upload).toHaveBeenCalledWith("l-1", file));
    await waitFor(() => expect(svc.list).toHaveBeenCalledTimes(2));
  });

  it("tệp > 4 MiB bị chặn ở client, không gửi", async () => {
    renderWithProviders(<LessonAttachmentsManager lessonId="l-1" readOnly={false} />);
    await screen.findByText("slide.pptx");

    await userEvent.upload(screen.getByTestId("attachment-file-input"), fileOf("video.zip", 5 * 1024 * 1024));

    expect((await screen.findByRole("alert")).textContent).toContain("4 MB");
    expect(svc.upload).not.toHaveBeenCalled();
  });

  it("server trả 413 → báo rõ dưới nút upload", async () => {
    svc.upload.mockRejectedValue(new ApiError(413, "UNKNOWN", "Request Entity Too Large"));
    renderWithProviders(<LessonAttachmentsManager lessonId="l-1" readOnly={false} />);
    await screen.findByText("slide.pptx");

    await userEvent.upload(screen.getByTestId("attachment-file-input"), fileOf("a.pdf", 4 * 1024 * 1024));

    expect((await screen.findByRole("alert")).textContent).toContain("vượt quá giới hạn 4 MB");
  });

  it("xoá sau khi xác nhận", async () => {
    svc.remove.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderWithProviders(<LessonAttachmentsManager lessonId="l-1" readOnly={false} />);

    await userEvent.click(await screen.findByRole("button", { name: "Xoá slide.pptx" }));

    await waitFor(() => expect(svc.remove).toHaveBeenCalledWith("l-1", "a-1"));
  });

  it("chỉ xem (khoá chờ duyệt) → không có nút upload/xoá", async () => {
    renderWithProviders(<LessonAttachmentsManager lessonId="l-1" readOnly />);
    await screen.findByText("slide.pptx");
    expect(screen.queryByRole("button", { name: /Tải tài liệu lên/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Xoá/ })).toBeNull();
  });
});

describe("validateAttachmentFile", () => {
  it("đúng 4 MiB vẫn hợp lệ, hơn 1 byte thì không", () => {
    expect(validateAttachmentFile(fileOf("a.pdf", 4 * 1024 * 1024))).toBeNull();
    expect(validateAttachmentFile(fileOf("a.pdf", 4 * 1024 * 1024 + 1))).toContain("4 MB");
  });
  it("đuôi không cho phép / tệp rỗng", () => {
    expect(validateAttachmentFile(fileOf("a.doc", 10))).toContain("không được hỗ trợ");
    expect(validateAttachmentFile(fileOf("a.pdf", 0))).toContain("rỗng");
  });
});
