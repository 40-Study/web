import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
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

    expect(await screen.findByText("Bài giảng rất rõ ràng")).toBeTruthy();
    expect(screen.getByText("Lan")).toBeTruthy();
    expect(screen.getByText("4.0")).toBeTruthy();
    expect(screen.getByText("1 đánh giá")).toBeTruthy();
    expect(list).toHaveBeenCalledWith("course-1", { page: 1, page_size: 10 });
    expect(screen.queryByText("Xem thêm đánh giá")).toBeNull();
  });

  it("khoá chưa có đánh giá hiện trạng thái rỗng", async () => {
    list.mockResolvedValue({ data: [], total: 0, page: 1, page_size: 10, average_rating: 0, rating_counts: {} });
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);
    expect(await screen.findByText("Chưa có đánh giá nào")).toBeTruthy();
  });

  it("'Xem thêm' nạp trang kế (page + 1, page_size không đổi), nối vào danh sách và ẩn nút khi đã đủ", async () => {
    const base = { total: 15, page_size: 10, average_rating: 4, rating_counts: { 4: 15 } };
    const pageOf = (prefix: string, n: number) =>
      Array.from({ length: n }, (_, i) => review(`${prefix}${i}`, `Người ${prefix}${i}`, `Nhận xét ${prefix}${i}`));
    list
      .mockResolvedValueOnce({ ...base, page: 1, data: pageOf("a", 10) })
      .mockResolvedValueOnce({ ...base, page: 2, data: pageOf("b", 5) });
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);

    fireEvent.click(await screen.findByText("Xem thêm đánh giá"));

    await waitFor(() => expect(list).toHaveBeenCalledWith("course-1", { page: 2, page_size: 10 }));
    expect(await screen.findByText("Nhận xét b4")).toBeTruthy();
    expect(screen.getByText("Nhận xét a0")).toBeTruthy();
    expect(screen.queryByText("Xem thêm đánh giá")).toBeNull();
    // Backend kẹp page_size tối đa 50: không bao giờ được xin lớn hơn.
    for (const call of list.mock.calls) expect(call[1].page_size).toBeLessThanOrEqual(50);
  });

  it("lỗi tải hiện hộp lỗi có nút thử lại", async () => {
    list.mockRejectedValue(new Error("boom"));
    const seen: string[] = [];
    const onErr = (e: ErrorEvent) => seen.push(`window:${e.message}`);
    const onRej = (r: unknown) => seen.push(`unhandled:${String(r)}`);
    const onExc = (r: unknown) => seen.push(`uncaught:${String(r)}`);
    window.addEventListener("error", onErr);
    process.on("unhandledRejection", onRej);
    process.on("uncaughtException", onExc);
    renderWithQuery(<CourseReviewsTab courseId="course-1" />);
    expect(await screen.findByRole("button", { name: /thử lại/i })).toBeTruthy();
    seen.push(`found calls=${list.mock.calls.length}`);
    try {
      cleanup();
      seen.push("cleanupOk");
    } catch (e) {
      seen.push(`cleanupThrew:${(e as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, 200));
    seen.push(`afterWait calls=${list.mock.calls.length}`);
    window.removeEventListener("error", onErr);
    process.off("unhandledRejection", onRej);
    process.off("uncaughtException", onExc);
    throw new Error(`DEBUG ${seen.join(" | ")}`);
  });
});
