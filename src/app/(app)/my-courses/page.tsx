"use client";

/**
 * My Courses Page - Shows enrolled courses and learning progress
 * Layout: 2-column with main content and sidebar
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, BookOpen, Award, ChevronRight } from "lucide-react";
import { formatStudyTime } from "@/lib/format-study-time";
import { useAuthStore } from "@/stores/auth.store";
import { useEnrolledCourses } from "@/hooks/use-courses";
import { useMyCertificates } from "@/hooks/queries/use-certificates";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { StatsWidgets } from "@/components/student/stats-widgets";
import { CurrentCourseHero } from "@/components/student/current-course-hero";
import { OtherCoursesSidebar } from "@/components/student/other-courses-sidebar";
import { EnrolledCourseCard, type EnrolledCourseClassLabel } from "@/components/student/enrolled-course-card";
import { useMyClassByCourse, useOpenClassesByCourse } from "@/hooks/queries/use-class-selection";
import { enrolledClassLabel } from "@/lib/class-selection";
import { AchievementSidebar } from "@/components/student/achievement-sidebar";
import { SupportCard } from "@/components/student/support-card";
import { compareByRecentAccess, pickContinueCourse } from "@/lib/continue-course";
import { formatCompletedMonth } from "@/lib/format-completed-month";
import { Button } from "@/components/ui/button";

/** Số khoá hiện khi chưa bấm "Xem tất cả". */
const COLLAPSED_COURSE_COUNT = 6;

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-muted/50 p-6">
      <div className="page-container !px-0">
        <div className="animate-pulse space-y-6">
          <div className="h-8 w-48 bg-muted-foreground/20 rounded" />
          <div className="h-4 w-64 bg-muted-foreground/20 rounded" />
          <div className="h-64 bg-muted-foreground/20 rounded-2xl" />
          <div className="grid grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 bg-muted-foreground/20 rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4">
      <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-4">
        <BookOpen className="w-10 h-10 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold text-foreground mb-2">
        Chưa có khoá học nào
      </h3>
      <p className="text-sm text-muted-foreground text-center mb-6 max-w-sm">
        Bạn chưa đăng ký khoá học nào. Khám phá các khoá học để bắt đầu hành trình học tập!
      </p>
      <Button asChild size="lg" className="h-auto gap-2 rounded-xl px-6 py-3 font-semibold">
        <Link href="/courses">
          Khám phá khoá học
          <ChevronRight className="w-4 h-4" />
        </Link>
      </Button>
    </div>
  );
}

export default function MyCoursesPage() {
  const { user } = useAuthStore();
  const {
    data: enrolledCourses = [],
    isLoading: coursesLoading,
    isError: coursesError,
    error: coursesErrorObj,
    refetch: refetchCourses,
  } = useEnrolledCourses();
  const { data: certificatesData } = useMyCertificates({ page_size: 5 });

  // Sort courses by last accessed, most recent first
  const sortedCourses = useMemo(
    () => [...enrolledCourses].sort(compareByRecentAccess),
    [enrolledCourses]
  );

  // Khoá "Tiếp tục học": cùng bộ chọn với /home (lib/continue-course) để hai trang không lệch nhau.
  const currentCourse = useMemo(() => pickContinueCourse(enrolledCourses), [enrolledCourses]);

  // Other courses being studied
  const otherCourses = useMemo(() => {
    if (!currentCourse) return sortedCourses.filter((c) => c.progress > 0 && c.progress < 100);
    return sortedCourses.filter(
      (c) => c.id !== currentCourse.id && c.progress > 0 && c.progress < 100
    );
  }, [sortedCourses, currentCourse]);

  // All enrolled courses (for grid)
  const allCourses = sortedCourses;

  // Lớp của học viên theo khoá: GET /courses/:id/my-class (thấy cả lớp đã kết thúc). GET /classes/me chỉ trả lớp của GIẢNG VIÊN
  // nên không dùng được cho học viên; backend cũ chưa có my-class (404) thì quay về `is_member` của lớp đang mở.
  // Chỉ hỏi các khoá đang hiện trong lưới.
  // "Xem tất cả" mở rộng ngay trong trang (đây đã là danh sách khoá đã ghi danh), thay vì đưa sang trang khám phá /courses.
  const [showAll, setShowAll] = useState(false);
  const visibleCourses = showAll ? allCourses : allCourses.slice(0, COLLAPSED_COURSE_COUNT);
  const visibleIds = visibleCourses.map((c) => String(c.id));
  const { byCourse: openClasses } = useOpenClassesByCourse(visibleIds);
  const myClasses = useMyClassByCourse(visibleIds);
  // Khoá tự học không có lớp: không "Chờ xếp lớp". Chưa biết hình thức (backend cũ) thì giữ nhãn như trước.
  const selfPacedIds = new Set(visibleCourses.filter((c) => c.deliveryMode === "self_paced").map((c) => String(c.id)));
  const classLabelOf = (courseId: string): EnrolledCourseClassLabel | null =>
    selfPacedIds.has(courseId) ? null : enrolledClassLabel(myClasses[courseId], openClasses[courseId]?.classes);

  // Calculate stats
  const stats = useMemo(() => {
    const totalProgress = enrolledCourses.length
      ? Math.round(enrolledCourses.reduce((sum, c) => sum + c.progress, 0) / enrolledCourses.length)
      : 0;
    // Thời gian học THẬT: cộng video_watched_seconds của mọi bài trong mọi khoá đã ghi danh
    // (backend trả về ở trường watched_seconds của /enrollments). Trước đây ô này hiển thị
    // chuỗi cứng "1h 45m" cho mọi người học.
    const totalSeconds = enrolledCourses.reduce((sum, c) => sum + (c.watchedSeconds ?? 0), 0);
    return {
      timeSpent: formatStudyTime(totalSeconds),
      progress: totalProgress,
    };
  }, [enrolledCourses]);

  // Map certificates to achievement format
  const achievements = useMemo(() => {
    const certs = certificatesData?.data ?? [];
    return certs.slice(0, 3).map((cert) => ({
      id: cert.id,
      title: cert.course_name || "Chứng chỉ",
      description: "",
      icon: "🏆",
      earnedAt: formatCompletedMonth(cert.issued_at),
      color: "bg-yellow-100",
    }));
  }, [certificatesData]);

  if (coursesLoading) {
    return <LoadingSkeleton />;
  }

  // Lỗi API phải hiển thị là LỖI, không được rơi vào empty-state "Chưa có khoá học nào".
  // Trước đây `data = []` mặc định khiến /enrollments trả 500 trông y hệt "bạn chưa đăng ký
  // khoá học nào" — học viên tưởng mất hết ghi danh. PR này còn khiến ô "Thời gian học" suy
  // ra từ cùng query đó, nên hậu quả rộng hơn (0m trông như chưa từng học).
  // Đặt trước `currentCourse`/`stats` vì cả hai đều đọc từ `enrolledCourses` rỗng.
  // Q10-STU-01: chỉ thay cả trang bằng hộp lỗi khi chưa có dữ liệu cache; có dữ liệu thì giữ + thông báo bên dưới.
  if (coursesError && enrolledCourses.length === 0) {
    return (
      <div className="min-h-screen bg-muted/50 p-6">
        <div className="page-container !px-0">
          <h1 className="text-2xl font-bold text-foreground mb-6">Khoá học của tôi</h1>
          <QueryState
            isError
            error={coursesErrorObj}
            onRetry={() => refetchCourses()}
          >
            {null}
          </QueryState>
        </div>
      </div>
    );
  }

  const firstName = user?.name?.split(" ").pop() || "bạn";

  return (
    <div className="min-h-screen bg-muted/50">
      <div className="page-container py-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Khoá học của tôi</h1>
            <p className="text-muted-foreground mt-1">
              Chào mừng trở lại {firstName}, hãy tập trung vào mục tiêu hôm nay.
            </p>
          </div>
          <StatsWidgets stats={stats} />
        </div>

        {coursesError && (
          <StaleDataNotice
            onRetry={() => refetchCourses()}
          />
        )}

        {enrolledCourses.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Content - 2 columns */}
            <div className="lg:col-span-2 space-y-8">
              {/* Đang học gần đây */}
              {currentCourse && (
                <section>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-2 h-2 rounded-full bg-green-500" />
                    <h2 className="text-xs font-bold text-green-700 uppercase tracking-wide">
                      Đang học gần đây
                    </h2>
                  </div>
                  {/* Không truyền nextLessonTitle: trước đây là nhãn giả "Tiếp tục bài học" đóng vai tên bài. */}
                  <CurrentCourseHero course={currentCourse} currentChapter="Đang học" />
                </section>
              )}

              {/* Khoá học của tôi - Grid */}
              <section>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary-500" />
                    <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                      Khoá học của tôi
                    </h2>
                  </div>
                  {allCourses.length > COLLAPSED_COURSE_COUNT && (
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      aria-expanded={showAll}
                      className="min-h-[44px] text-xs font-semibold text-primary-600 hover:text-primary-700 transition-colors sm:min-h-0 dark:text-primary-400 dark:hover:text-primary-300"
                    >
                      {showAll ? "Thu gọn" : `Xem tất cả (${allCourses.length})`}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {visibleCourses.map((course, index) => (
                    <EnrolledCourseCard
                      key={course.id}
                      course={course}
                      classLabel={classLabelOf(String(course.id))}
                      priority={index === 0 && !currentCourse}
                    />
                  ))}
                </div>
              </section>
            </div>

            {/* Sidebar - 1 column */}
            <div className="space-y-6">
              {/* Đang học khác */}
              {otherCourses.length > 0 && (
                <OtherCoursesSidebar courses={otherCourses} maxItems={3} />
              )}

              {/* Bức tường thành tựu */}
              {achievements.length > 0 ? (
                <AchievementSidebar achievements={achievements} />
              ) : (
                <div className="bg-card rounded-2xl p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-4">
                    <Award className="w-4 h-4 text-yellow-500" />
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
                      Bức tường thành tựu
                    </h3>
                  </div>
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Hoàn thành khoá học để nhận chứng chỉ đầu tiên!
                  </p>
                  <Link
                    href="/achievements"
                    className="block text-center text-xs font-semibold text-primary-600 hover:text-primary-700 transition-colors py-2 border-t border-border dark:text-primary-400 dark:hover:text-primary-300"
                  >
                    Xem chứng chỉ của tôi →
                  </Link>
                </div>
              )}

              {/* Cần hỗ trợ? */}
              <SupportCard variant="gradient" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
