import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { info: vi.fn(), error: vi.fn() } }));

import type { MessageAttachment } from "@/services/conversation.service";
import { MessageAttachments } from "./message-attachments";

const future = new Date(Date.now() + 10 * 60_000).toISOString();
const past = new Date(Date.now() - 60_000).toISOString();

const img: MessageAttachment = {
  id: "a1",
  file_name: "anh.png",
  file_url: "https://minio.example/anh.png?sig=1",
  url_expires_at: future,
  mime_type: "image/png",
  file_size: 2048,
};
const pdf: MessageAttachment = {
  id: "a2",
  file_name: "bai-tap.pdf",
  file_url: "https://minio.example/bai-tap.pdf?sig=1",
  url_expires_at: future,
  mime_type: "application/pdf",
  file_size: 3 * 1024 * 1024,
};

describe("MessageAttachments", () => {
  it("ảnh hiện thu nhỏ, tệp khác là chip tên + dung lượng; cả hai trỏ tới signed URL", () => {
    render(<MessageAttachments attachments={[img, pdf]} isOwn={false} />);
    const image = screen.getByRole("img", { name: "anh.png" }) as HTMLImageElement;
    expect(image.src).toBe(img.file_url);
    expect(screen.getByRole("link", { name: "Mở ảnh anh.png" }).getAttribute("href")).toBe(img.file_url);
    const chip = screen.getByRole("link", { name: "Tải bai-tap.pdf" });
    expect(chip.getAttribute("href")).toBe(pdf.file_url);
    expect(chip.getAttribute("rel")).toContain("noopener");
    expect(chip.textContent).toContain("3 MB");
  });

  it("link đã hết hạn: không mở link chết mà gọi làm mới", () => {
    const onExpired = vi.fn();
    render(<MessageAttachments attachments={[{ ...pdf, url_expires_at: past }]} isOwn onExpired={onExpired} />);
    const chip = screen.getByRole("link", { name: "Tải bai-tap.pdf" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    chip.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it("server chưa ký được URL (file_url rỗng): nút thử lại thay vì link hỏng", () => {
    const onExpired = vi.fn();
    render(<MessageAttachments attachments={[{ ...pdf, file_url: "" }]} isOwn={false} onExpired={onExpired} />);
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /bai-tap.pdf/ }));
    expect(onExpired).toHaveBeenCalled();
  });

  it("ảnh tải lỗi (URL hết hạn khi cuộn tới): làm mới MỘT lần cho mỗi tệp, lỗi tiếp không lặp", () => {
    const onExpired = vi.fn();
    const { rerender } = render(<MessageAttachments attachments={[img]} isOwn={false} onExpired={onExpired} />);
    fireEvent.error(screen.getByRole("img", { name: "anh.png" }));
    expect(onExpired).toHaveBeenCalledTimes(1);
    // Tin tải lại với URL mới nhưng vẫn lỗi: không gọi làm mới nữa.
    rerender(<MessageAttachments attachments={[{ ...img, file_url: "https://minio.example/anh.png?sig=2" }]} isOwn={false} onExpired={onExpired} />);
    fireEvent.error(screen.getByRole("img", { name: "anh.png" }));
    expect(onExpired).toHaveBeenCalledTimes(1);
  });
});
