"use client";

import { useState } from "react";
import { CourseReviews } from "@/components/course/course-reviews";
import { mapApiReviewsToDisplay, toRatingPercentages } from "@/components/course/course-reviews-mapping";
import { QueryState } from "@/components/common/query-state";
import { useCourseReviewPages } from "@/hooks/queries/use-reviews";

// Backend kẹp page_size tối đa 50; 10 mỗi lần giữ danh sách ngắn, "Xem thêm" nạp trang kế rồi nối vào.
const PAGE_SIZE = 10;

/**
 * Tab "Đánh giá" của giảng viên: danh sách + tổng quan sao của khoá, dùng chung GET /courses/:id/reviews với
 * trang công khai. Backend chưa có API giảng viên trả lời đánh giá nên tab chỉ xem.
 */
export function CourseReviewsTab({ courseId }: { courseId: string }) {
  const [pageCount, setPageCount] = useState(1);
  const { summary, reviews, total, isLoading, isError, error, refetch, hasMore, isFetchingMore } =
    useCourseReviewPages(courseId, PAGE_SIZE, pageCount);

  return (
    <QueryState
      isLoading={isLoading}
      isError={isError}
      error={error}
      hasData={summary !== undefined}
      onRetry={() => refetch()}
    >
      {summary && (
        <CourseReviews
          rating={Number(summary.average_rating ?? 0)}
          reviewCount={total}
          reviews={mapApiReviewsToDisplay(reviews)}
          ratingDistribution={toRatingPercentages(summary.rating_counts, total)}
          hasMore={hasMore}
          onLoadMore={() => {
            if (!isFetchingMore) setPageCount((n) => n + 1);
          }}
        />
      )}
    </QueryState>
  );
}
