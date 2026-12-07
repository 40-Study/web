"use client";

/**
 * Course detail page - 2-column layout
 * Left: learning outcomes, syllabus, requirements, instructor
 * Right: sticky sidebar with video preview, price, CTAs, voucher
 */

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { notFound } from "next/navigation";
import { CourseDetailHeader } from "@/components/course/course-detail-header";
import { CourseDetailContent } from "@/components/course/course-detail-content";
import { CourseDetailSidebar } from "@/components/course/course-detail-sidebar";
import { CourseClassSection } from "@/components/course/class-picker/course-class-section";
import { useCourseClassPick } from "@/components/course/class-picker/use-course-class-pick";
import { useCourseBySlug, useEnrolledCourses, useEnrollCourse } from "@/hooks/use-courses";
import { useCourseReviews } from "@/hooks/queries/use-reviews";
import { resolveCourseRatingSummary } from "@/components/course/course-rating-summary";
import { useAuthStore } from "@/stores/auth.store";
import { getErrorMessage } from "@/lib/error-messages";
import { normalizeDeliveryMode } from "@/lib/course-delivery-mode";
import { courseLearnHref } from "@/lib/course-learn-href";
import { CourseFreePreviewDialog } from "@/components/course/course-free-preview-dialog";
import { RetryButton } from "@/components/common/retry-button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";

function LoadingSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-48 bg-primary-900/80" />
      <div className="page-container grid gap-8 py-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="h-6 w-1/3 rounded bg-muted" />
          <div className="h-32 rounded bg-muted" />
          <div className="h-48 rounded bg-muted" />
        </div>
        <div className="h-80 rounded-2xl bg-muted" />
      </div>
    </div>
  );
}

export default function CourseDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params.slug;

  const [justEnrolled, setJustEnrolled] = useState(false);
  const [trialOpen, setTrialOpen] = useState(false);

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const { data: course, isLoading, error, refetch } = useCourseBySlug(slug);
  // Hook tự bỏ qua khi chưa đăng nhập (enabled: isAuthenticated) — xem
  // use-courses.ts; nếu vẫn gọi thì khách bị 401 rồi đá về /login.
  const { data: enrolledCourses = [], isLoading: enrolledLoading } = useEnrolledCourses();
  const enrollMutation = useEnrollCourse();
  // Số liệu đánh giá THẬT từ bảng reviews (public, không cần đăng nhập) —
  // trước đây header hiện "4.8 (318 đánh giá)" lấy từ cột lưu sẵn trên
  // courses, không đồng bộ với reviews thật (0 review) (QA khách+học sinh P2,
  // 260927; verify-260927 xác nhận root cause là cột dẫn xuất không đồng bộ).
  const {
    data: reviewsData,
    isError: reviewsError,
    refetch: refetchReviews,
  } = useCourseReviews(course?.id ? String(course.id) : "");
  // QA-A-02: phân biệt "đang tải" với "không có đánh giá" — xem course-rating-summary.ts.
  const ratingSummary = resolveCourseRatingSummary({
    reviews: reviewsData,
    isError: reviewsError,
    fallback: { rating: course?.rating, reviewCount: course?.reviewCount },
  });

  const enrolledCourse = useMemo(() => {
    return enrolledCourses.find(
      (c) => c.slug === slug || String(c.id) === String(course?.id)
    );
  }, [enrolledCourses, slug, course?.id]);

  const isEnrolled = Boolean(enrolledCourse) || justEnrolled;
  const progress = enrolledCourse?.progress ?? 0;
  // Lớp đang chọn ở mục "Lớp học & lịch học": đi cùng thêm giỏ / mua ngay (sidebar) và đăng ký miễn phí (dưới).
  // Khoá học theo lớp chưa có lớp mở còn chỗ: không bán, thay nút mua bằng "đăng ký nhận thông báo khai giảng" (`classPick.intakeOnly`).
  const classPick = useCourseClassPick(
    course?.id ? String(course.id) : "",
    isEnrolled,
    normalizeDeliveryMode(course?.deliveryMode)
  );

  const firstLessonId = useMemo(() => {
    if (!course) return null;
    return course.sections?.flatMap((s) => s.lessons)[0]?.id ?? null;
  }, [course]);

  const previewLessonId = useMemo(() => {
    if (!course) return firstLessonId;
    const allLessons = course.sections?.flatMap((s) => s.lessons) ?? [];
    return allLessons.find((l) => l.isFreePreview)?.id ?? firstLessonId;
  }, [firstLessonId, course]);

  if (isLoading) return <LoadingSkeleton />;

  // Chỉ thay nội dung bằng khối lỗi khi chưa có khoá học nào được tải; refetch nền lỗi thì giữ dữ liệu đã có (#142 M2).
  if (error && !course) {
    // N13: không in thẳng error.message (lộ "invalid UUID length: 14"); slug không tồn tại đã được
    // hook trả null → nhánh notFound() bên dưới. Còn lại là lỗi mạng/server thật.
    return (
      <div className="page-container py-16 text-center">
        <h2 className="text-2xl font-bold text-destructive mb-2">Lỗi tải khoá học</h2>
        <p className="text-muted-foreground mb-4">
          {getErrorMessage(error, "Không thể tải thông tin khoá học, vui lòng thử lại")}
        </p>
        {/* Q9-PG-03: lỗi tải tạm thời phải có nút thử lại, như trang giảng viên / cuộc thi / diễn đàn. */}
        <RetryButton onRetry={() => refetch()} />
      </div>
    );
  }

  if (!course) notFound();

  const courseSlug = course.slug;

  const handleStartLearning = () => {
    // Vào bài chưa học đầu tiên (như "Tiếp tục học" ở các trang khác), không luôn mở bài 1.
    router.push(courseLearnHref(courseSlug));
  };

  const handleEnroll = async () => {
    // Trang này CÔNG KHAI — khách chưa đăng nhập vẫn xem được. Đăng ký thì
    // cần tài khoản, nên đưa sang login kèm redirect quay lại đúng khoá học.
    if (!isAuthenticated) {
      router.push(`/login?redirect=${encodeURIComponent(`/courses/${courseSlug}`)}`);
      return;
    }
    if (isEnrolled) {
      handleStartLearning();
      return;
    }
    // Nút đã khoá lúc này, đây là lớp bảo vệ thứ hai: chưa biết khoá có lớp không / chưa chọn lớp thì không ghi danh không lớp.
    if (classPick.pending || classPick.intakeOnly || (classPick.required && !classPick.classId)) return;
    try {
      await enrollMutation.mutateAsync(
        classPick.classId ? { courseId: String(course.id), classId: classPick.classId } : String(course.id)
      );
      setJustEnrolled(true);
      // Toast thành công do `useEnrollCourse` phát — không phát thêm ở đây kẻo hiện hai toast chồng nhau (QA3 Q17).
    } catch {
      // Error toast handled inside mutation hook
    }
  };

  // Phát video xem thử ngay trên trang bằng endpoint công khai; /learn cần đăng nhập nên khách bị đá về /login.
  const handleTrial = () => {
    if (previewLessonId) setTrialOpen(true);
  };

  return (
    <div>
      {/* Q10 #148 H1: refetch nền lỗi mà còn khoá học cache thì giữ trang + báo "Thử lại" (không nuốt lỗi âm thầm). */}
      {error && (
        <div className="page-container pt-4">
          <StaleDataNotice resourceLabel="thông tin khoá học" onRetry={() => refetch()} />
        </div>
      )}
      <CourseDetailHeader
        course={course}
        isEnrolled={isEnrolled}
        ratingSummary={ratingSummary}
      />

      <div className="page-container py-8">
        <div className="grid gap-8 lg:grid-cols-3">
          <div className="space-y-8 lg:col-span-2">
            {classPick.visible && <CourseClassSection pick={classPick} />}
            <CourseDetailContent
              course={course}
              isEnrolled={isEnrolled}
              courseSlug={courseSlug}
              reviewsData={reviewsData}
              reviewsState={reviewsData ? "ready" : reviewsError ? "error" : "loading"}
              onRetryReviews={() => void refetchReviews()}
            />
          </div>

          <div className="lg:col-span-1">
            <CourseDetailSidebar
              course={course}
              isEnrolled={isEnrolled}
              enrollmentPending={enrolledLoading}
              progress={progress}
              onEnroll={handleEnroll}
              onStartLearning={handleStartLearning}
              onTrial={handleTrial}
              classSelection={{
                classId: classPick.classId,
                className: classPick.className,
                openClass: Array.isArray(classPick.classes) ? classPick.classes.find((c) => c.id === classPick.classId) : undefined,
                required: classPick.required,
                pending: classPick.pending,
                intakeOnly: classPick.intakeOnly,
              }}
            />
          </div>
        </div>
      </div>
      {/* Chỉ dựng khi mở: hộp thoại tự gọi API xem thử, không gọi khi khách chưa bấm. */}
      {trialOpen && (
        <CourseFreePreviewDialog
          open
          onOpenChange={setTrialOpen}
          courseSlug={courseSlug}
          lessonId={previewLessonId ? String(previewLessonId) : null}
        />
      )}
    </div>
  );
}
