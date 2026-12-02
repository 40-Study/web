/**
 * Trang sửa khoá: chọn ảnh bìa mới mà tải lên lỗi thì bấm "Lưu thay đổi" không được xoá ảnh bìa đang có ở backend.
 * Trước đây URL bị xoá ngay khi chọn ảnh, tải lỗi vẫn lưu được và gửi `thumbnail_url: ""`.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCourse } from "@/services/course.service";

const post = vi.hoisted(() => vi.fn());
const mutate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api-client", () => ({ api: { post } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/queries/use-courses", () => ({ useUpdateCourse: () => ({ mutate, isPending: false }) }));
vi.mock("@/hooks/use-video-upload", () => ({
  useVideoUpload: () => ({ upload: vi.fn(), progress: 0, isUploading: false, uploadId: null, error: null, reset: vi.fn() }),
}));
vi.mock("@/components/ui/safe-image", () => ({
  SafeImage: ({ src, alt }: { src: string; alt: string }) => <span role="img" aria-label={alt} data-src={src} />,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// Hai bước còn lại của form không liên quan tới ảnh bìa (và kéo theo hook danh mục).
vi.mock("./course-basic-info-step", () => ({ CourseBasicInfoStep: () => null }));
vi.mock("./course-pricing-step", () => ({ CoursePricingStep: () => null }));

import { CourseEditForm } from "./course-edit-form";

const baseCourse = {
  id: "course-1",
  title: "Khoá React",
  description: "Mô tả",
  is_free: true,
  price: 0,
  level: "beginner",
  language: "vi",
} as unknown as ApiCourse;

function pickCover(container: HTMLElement) {
  const input = container.querySelector('input[accept="image/*"]')!;
  fireEvent.change(input, { target: { files: [new File(["image"], "new.png", { type: "image/png" })] } });
}
const saveButton = () => screen.getByRole("button", { name: "Lưu thay đổi" }) as HTMLButtonElement;

beforeEach(() => {
  post.mockReset();
  mutate.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:new-cover");
  URL.revokeObjectURL = vi.fn();
});

describe("CourseEditForm: ảnh bìa tải lỗi", () => {
  it("có ảnh bìa cũ: tải ảnh mới lỗi thì giữ ảnh cũ, Lưu gửi lại đúng URL cũ (không gửi rỗng)", async () => {
    post.mockRejectedValue(new Error("offline"));
    const { container } = render(<CourseEditForm course={{ ...baseCourse, thumbnail_url: "/old-cover.png" }} />);
    pickCover(container);
    expect(saveButton().disabled).toBe(true);

    await waitFor(() => expect(saveButton().disabled).toBe(false));
    expect(screen.getByRole("img", { name: "Xem trước ảnh bìa" }).getAttribute("data-src")).toBe("/old-cover.png");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:new-cover");

    fireEvent.click(saveButton());
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0].data.thumbnail_url).toBe("/old-cover.png");
  });

  it("chưa có ảnh bìa: tải lỗi thì nút Lưu bị khoá ('Ảnh bìa chưa tải lên') tới khi tải lại thành công", async () => {
    post.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ data: { data: { url: "/retry.png" } } });
    const { container } = render(<CourseEditForm course={{ ...baseCourse, thumbnail_url: "" }} />);
    pickCover(container);
    await screen.findByRole("button", { name: "Thử tải ảnh lại" });
    expect(saveButton().disabled).toBe(true);
    expect(saveButton().getAttribute("title")).toBe("Ảnh bìa chưa tải lên");
    fireEvent.click(saveButton());
    expect(mutate).not.toHaveBeenCalled();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Thử tải ảnh lại" })));
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    fireEvent.click(saveButton());
    expect(mutate.mock.calls[0][0].data.thumbnail_url).toBe("/retry.png");
  });
});
