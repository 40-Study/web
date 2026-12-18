"use client";

import { useState } from "react";
import { CourseReviews } from "@/components/course/course-reviews";
import { mapApiReviewsToDisplay, toRatingPercentages } from "@/components/course/course-reviews-mapping";
import { QueryState } from "@/components/common/query-state";
import { useCourseReviews } from "@/hooks/queries/use-reviews";

const PAGE_SIZE = 10;

/**
 * Tab "Đánh giá" của giảng viên: danh sách + tổng quan sao của khoá, dùng chung GET /courses/:id/reviews với
 * trang công khai. Backend chưa có API giảng viên trả lời đánh giá nên tab chỉ xem.
 * "Xem thêm" nạp lại với page_size lớn hơn để giữ danh sách liền mạch, không phải nối trang.
 */
export function CourseReviewsTab({ courseId }: { courseId: string }) {
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const { data, isLoading, isError, error, refetch } = useCourseReviews(courseId, { page: 1, page_size: pageSize });

  const total = data?.total ?? 0;
  const reviews = data?.data ?? [];

  return (
    <QueryState
      isLoading={isLoading}
      isError={isError}
      error={error}
      hasData={data !== undefined}
      onRetry={() => refetch()}
    >
      {data && (
        <CourseReviews
          rating={Number(data.average_rating ?? 0)}
          reviewCount={total}
          reviews={mapApiReviewsToDisplay(reviews)}
          ratingDistribution={toRatingPercentages(data.rating_counts, total)}
          hasMore={reviews.length < total}
          onLoadMore={() => setPageSize((n) => n + PAGE_SIZE)}
        />
      )}
    </QueryState>
  );
}
