import { useQueries, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { reviewService, CreateReviewDTO, UpdateReviewDTO } from "@/services/review.service";
import { getErrorMessage } from "@/lib/error-messages";

// ─── Query keys ────────────────────────────────────────────────────────────

export const reviewKeys = {
  all: ["reviews"] as const,
  list: (courseId: string) => [...reviewKeys.all, "list", courseId] as const,
};

// ─── Queries ───────────────────────────────────────────────────────────────

export function useCourseReviews(courseId: string, params?: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: [...reviewKeys.list(courseId), params],
    queryFn: () => reviewService.list(courseId, params),
    enabled: !!courseId,
  });
}

/**
 * Danh sách đánh giá tải theo trang ("Xem thêm"): trang 1..pageCount, mỗi trang một query riêng rồi nối lại. Backend kẹp
 * page_size tối đa 50 nên không thể tăng page_size để lấy thêm, phải gọi trang kế (`page`). Khoá nằm dưới
 * `reviewKeys.list` nên mọi mutation đều làm mới các trang đã nạp.
 */
export function useCourseReviewPages(courseId: string, pageSize: number, pageCount: number) {
  const results = useQueries({
    queries: Array.from({ length: pageCount }, (_, i) => ({
      queryKey: [...reviewKeys.list(courseId), "page", pageSize, i + 1],
      queryFn: () => reviewService.list(courseId, { page: i + 1, page_size: pageSize }),
      enabled: !!courseId,
    })),
  });
  // Đánh giá mới chen vào đầu danh sách có thể đẩy một dòng sang trang sau: bỏ trùng theo id.
  const seen = new Set<string>();
  const reviews = results
    .flatMap((r) => r.data?.data ?? [])
    .filter((r) => !seen.has(r.id) && !!seen.add(r.id));
  const first = results[0]?.data;
  const last = results[results.length - 1];
  const total = last?.data?.total ?? first?.total ?? 0;
  return {
    reviews,
    total,
    // Tổng quan sao lấy từ trang 1 (cùng giá trị ở mọi trang).
    summary: first,
    isLoading: results[0]?.isLoading ?? false,
    isError: results.some((r) => r.isError),
    error: results.find((r) => r.isError)?.error,
    refetch: () => Promise.all(results.filter((r) => r.isError || r.data === undefined).map((r) => r.refetch())),
    // Còn trang sau khi trang cuối đã nạp xong, không rỗng và số dòng nạp được chưa tới `total`.
    hasMore: last?.data !== undefined && last.data.data.length > 0 && reviews.length < total,
    isFetchingMore: results.some((r) => r.isFetching),
  };
}

// ─── Mutations ─────────────────────────────────────────────────────────────

export function useCreateReview(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateReviewDTO) => reviewService.create(courseId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewKeys.list(courseId) });
      toast.success("Đã gửi đánh giá");
    },
    // S6: backend trả 403 khi chưa ghi danh (hoặc đơn đã hoàn tiền) và 409 khi đã đánh giá; hiện đúng lý do.
    onError: (error) => {
      toast.error(getErrorMessage(error, "Không thể gửi đánh giá"));
    },
  });
}

export function useUpdateReview(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reviewId, data }: { reviewId: string; data: UpdateReviewDTO }) =>
      reviewService.update(reviewId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewKeys.list(courseId) });
      toast.success("Đã cập nhật đánh giá");
    },
    onError: () => {
      toast.error("Không thể cập nhật đánh giá");
    },
  });
}

export function useDeleteReview(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reviewId: string) => reviewService.delete(reviewId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewKeys.list(courseId) });
      toast.success("Đã xoá đánh giá");
    },
    onError: () => {
      toast.error("Không thể xoá đánh giá");
    },
  });
}

export function useReviewReaction(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      reviewId,
      action,
      reactionType,
    }: {
      reviewId: string;
      action: "add" | "remove";
      reactionType?: "helpful" | "not_helpful";
    }) =>
      action === "add" && reactionType
        ? reviewService.addReaction(reviewId, { reaction_type: reactionType })
        : reviewService.removeReaction(reviewId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewKeys.list(courseId) });
    },
  });
}
