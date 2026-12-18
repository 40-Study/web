"use client";

import { CourseReviews } from "@/components/course/course-reviews";
import { mapApiReviewsToDisplay, toRatingPercentages } from "@/components/course/course-reviews-mapping";
import { QueryState } from "@/components/common/query-state";
import { useCourseReviewsPaged } from "@/hooks/queries/use-reviews";

// Backend kẹp page_size tối đa 50; 10 mỗi lần giữ danh sách ngắn, "Xem thêm" nạp trang kế rồi nối vào.
const PAGE_SIZE = 10;

/**
 * Tab "Đánh giá" của giảng viên: danh sách + tổng quan sao của khoá, dùng chung GET /courses/:id/reviews với
 * trang công khai. Backend chưa có API giảng viên trả lời đánh giá nên tab chỉ xem.
 */
export function CourseReviewsTab({ courseId }: { courseId: string }) {
  const { latest, reviews, total, isLoading, isError, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useCourseReviewsPaged(courseId, PAGE_SIZE);

  return (
    <QueryState
      isLoading={isLoading}
      isError={isError}
      error={error}
      hasData={latest !== undefined}
      onRetry={() => refetch()}
    >
      {latest && (
        <CourseReviews
          rating={Number(latest.average_rating ?? 0)}
          reviewCount={total}
          reviews={mapApiReviewsToDisplay(reviews)}
          ratingDistribution={toRatingPercentages(latest.rating_counts, total)}
          hasMore={hasNextPage && reviews.length < total}
          onLoadMore={() => {
            if (!isFetchingNextPage) fetchNextPage();
          }}
        />
      )}
    </QueryState>
  );
}
