import type { Review as DisplayReview } from "@/types/course";
import type { Review as ApiReview } from "@/services/review.service";

/** API Review (phẳng: user_name/avatar_url) -> shape CourseReviews đang render (user lồng nhau, content, createdAt...). */
export function mapApiReviewsToDisplay(reviews: ApiReview[]): DisplayReview[] {
  return reviews.map((r) => ({
    id: r.id,
    user: {
      id: r.user_id,
      name: r.user_name || "Học viên",
      avatar: r.avatar_url,
    },
    rating: r.rating,
    content: r.comment ?? "",
    createdAt: r.created_at ?? "",
    helpful: r.helpful_count,
  }));
}

/** rating_counts là SỐ LƯỢNG review/mức sao — CourseReviews cần PHẦN TRĂM để vẽ thanh phân bố. */
export function toRatingPercentages(
  counts: Record<number, number> | undefined,
  total: number
): Record<number, number> {
  if (!counts || total <= 0) return {};
  const result: Record<number, number> = {};
  for (const star of [1, 2, 3, 4, 5]) {
    result[star] = Math.round(((counts[star] ?? 0) / total) * 100);
  }
  return result;
}
