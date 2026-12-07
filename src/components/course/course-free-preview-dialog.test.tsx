/**
 * "Xem thử miễn phí": khách chưa đăng nhập xem bài xem thử qua endpoint công khai ngay trên trang
 * khoá học, không bị chuyển sang /learn (route cần đăng nhập).
 */

import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
// Trình phát HLS không chạy được trong jsdom; chỉ cần biết nó nhận đúng video.
vi.mock("@/components/course/video-preview-modal", () => ({
  VideoPreviewModal: ({ open, previewing }: { open: boolean; previewing: { content: { title: string } } | null }) =>
    open ? <div data-testid="video-modal">{previewing?.content.title}</div> : null,
}));

// eslint-disable-next-line import/first
import { CourseFreePreviewDialog } from "./course-free-preview-dialog";
// eslint-disable-next-line import/first
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";

const LESSON_ID = "11111111-1111-4111-8111-111111111111";

function renderDialog(open = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CourseFreePreviewDialog open={open} onOpenChange={vi.fn()} courseSlug="khoa-demo" lessonId={LESSON_ID} />
    </QueryClientProvider>
  );
}

describe("CourseFreePreviewDialog", () => {
  beforeEach(() => resetMockApi());

  it("gọi endpoint công khai và phát video xem thử", async () => {
    mockApi.get.mockResolvedValue(
      envelope([{ id: "c1", lesson_id: LESSON_ID, type: "video", title: "Video giới thiệu", video_url: "https://cdn/x.mp4", display_order: 0 }])
    );
    renderDialog();

    expect((await screen.findByTestId("video-modal")).textContent).toBe("Video giới thiệu");
    expect(mockApi.get).toHaveBeenCalledWith(`/courses/khoa-demo/preview-lessons/${LESSON_ID}/contents`);
  });

  it("bài xem thử không có video thì báo rõ, không im lặng", async () => {
    mockApi.get.mockResolvedValue(envelope([]));
    renderDialog();

    expect(await screen.findByText("Bài xem thử này chưa có video.")).toBeTruthy();
  });

  it("không gọi API khi hộp thoại đóng", () => {
    renderDialog(false);
    expect(mockApi.get).not.toHaveBeenCalled();
  });
});
