import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const list = vi.hoisted(() => vi.fn());
vi.mock("@/services/review.service", () => ({ reviewService: { list } }));

import { CourseReviewsTab } from "./course-reviews-tab";

const review = (id: string, name: string, comment: string) => ({
  id,
  course_id: "course-1",
  user_id: `u-${id}`,
  user_name: name,
  rating: 4,
  comment,
  created_at: "2026-12-01T00:00:00Z",
});

beforeEach(() => list.mockReset());

describe("CourseReviewsTab", () => {
  it("hiện điểm trung bình, tổng số và nội dung đánh giá của khoá", async () => {
    list.mockResolvedValue({
      data: [review("r1", "Lan", "Bài giảng rất rõ ràng")],
      total: 1,
      page: 1,
      page_size: 10,
      average_rating: 4,
      rating_counts: { 4: 1 },
    });
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);

    expect(await screen.findByText("Bài giảng rất rõ ràng")).toBeInTheDocument();
    expect(screen.getByText("Lan")).toBeInTheDocument();
    expect(screen.getByText("4.0")).toBeInTheDocument();
    expect(screen.getByText("1 đánh giá")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith("course-1", { page: 1, page_size: 10 });
    expect(screen.queryByText("Xem thêm đánh giá")).not.toBeInTheDocument();
  });

  it("khoá chưa có đánh giá hiện trạng thái rỗng", async () => {
    list.mockResolvedValue({ data: [], total: 0, page: 1, page_size: 10, average_rating: 0, rating_counts: {} });
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);
    expect(await screen.findByText("Chưa có đánh giá nào")).toBeInTheDocument();
  });

  it("còn đánh giá chưa tải thì 'Xem thêm' nạp page_size lớn hơn", async () => {
    list.mockResolvedValue({
      data: [review("r1", "Lan", "Tốt")],
      total: 15,
      page: 1,
      page_size: 10,
      average_rating: 4,
      rating_counts: { 4: 15 },
    });
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);

    fireEvent.click(await screen.findByText("Xem thêm đánh giá"));
    await waitFor(() => expect(list).toHaveBeenCalledWith("course-1", { page: 1, page_size: 20 }));
  });

  it("lỗi tải hiện hộp lỗi có nút thử lại", async () => {
    list.mockRejectedValue(new Error("boom"));
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);
    expect(await screen.findByRole("button", { name: /thử lại/i })).toBeInTheDocument();
  });
});
