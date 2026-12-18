import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
 * Danh sách đánh giá tải theo trang ("Xem thêm"). Backend kẹp page_size tối đa 50 nên không thể tăng page_size để lấy
 * thêm: phải gọi trang kế (`page`) rồi nối lại. Khoá nằm dưới `reviewKeys.list` nên mọi mutation đều làm mới danh sách.
 */
export function useCourseReviewsPaged(courseId: string, pageSize: number) {
  const query = useInfiniteQuery({
    queryKey: [...reviewKeys.list(courseId), "paged", pageSize],
    queryFn: ({ pageParam }) => reviewService.list(courseId, { page: pageParam, page_size: pageSize }),
    initialPageParam: 1,
    // Còn trang sau khi số dòng đã đi qua chưa tới `total`; trang rỗng thì dừng để không hỏi mãi khi `total` lệch.
    getNextPageParam: (last, pages) =>
      last.data.length > 0 && pages.length * pageSize < last.total ? pages.length + 1 : undefined,
    enabled: !!courseId,
  });
  // Đánh giá mới chen vào đầu danh sách có thể đẩy một dòng sang trang sau: bỏ trùng theo id.
  const seen = new Set<string>();
  const reviews = (query.data?.pages ?? []).flatMap((p) => p.data).filter((r) => !seen.has(r.id) && !!seen.add(r.id));
  const latest = query.data?.pages.at(-1);
  // Chọn từng field thay vì spread `query`: spread đọc mọi getter của kết quả react-query (kể cả `promise`).
  return {
    reviews,
    latest,
    total: latest?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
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
