"use client";

import Link from "next/link";
import { Loader2, Sparkles } from "lucide-react";
import { useChildRecommendedCourses } from "@/hooks/queries/use-parent-dashboard";
import { courseLevelLabel } from "@/lib/course-level";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { BuyForChildButton } from "./buy-for-child-button";
import { ChildSectionError } from "./child-section-error";

/**
 * G8: khoá gợi ý theo con (GET /parent/children/:id/recommended-courses, backend #163). Lý do gợi ý (`reason`) do
 * backend viết; mỗi khoá mở trang chi tiết công khai theo slug để xem trước, và có nút "Mua cho con" mua ngay cho đúng con này.
 */
export function ChildRecommendedCourses({ childId }: { childId: string }) {
  const { data, isLoading, isError, refetch } = useChildRecommendedCourses(childId);

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="flex justify-center py-6">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
      </div>
    );
  } else if (isError && !data) {
    body = <ChildSectionError label="khoá học gợi ý" onRetry={() => refetch()} />;
  } else if (!data || data.length === 0) {
    body = <p className="py-4 text-center text-sm text-muted-foreground dark:text-gray-400">Chưa có khoá học phù hợp để gợi ý.</p>;
  } else {
    body = (
      <ul className="grid gap-3 sm:grid-cols-2" data-testid="recommended-courses">
        {data.map((course) => (
          <li key={course.id} className="rounded-lg border border-border/70 p-3 dark:border-gray-800">
            <Link
              href={`/courses/${encodeURIComponent(course.slug)}`}
              className="font-medium text-foreground hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400"
            >
              {course.title}
            </Link>
            <p className="mt-0.5 text-xs text-muted-foreground dark:text-gray-400">
              {[courseLevelLabel(course.level), `${course.total_lessons} bài học`, course.is_free ? "Miễn phí" : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {course.reason && <p className="mt-2 text-sm text-foreground/85 dark:text-gray-300">{course.reason}</p>}
            <div className="mt-3">
              <BuyForChildButton childId={childId} slug={course.slug} title={course.title} />
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section
      aria-labelledby="child-recommended-heading"
      className="rounded-lg border border-border/70 p-3 dark:border-gray-800"
    >
      <h2
        id="child-recommended-heading"
        className="flex items-center gap-2 text-base font-semibold text-foreground dark:text-gray-100"
      >
        <Sparkles className="h-4 w-4" aria-hidden />
        Khoá học gợi ý cho con
      </h2>
      <div className="mt-3">
        {/* Refetch nền lỗi mà còn danh sách cũ (kể cả rỗng): giữ + báo "Thử lại" (Q10 #148 H1). */}
        {isError && data && <StaleDataNotice resourceLabel="khoá học gợi ý" onRetry={() => refetch()} />}
        {body}
      </div>
    </section>
  );
}
