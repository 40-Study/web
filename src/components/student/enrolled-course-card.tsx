"use client";

import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { Badge } from "@/components/ui/badge";
import { CourseDeliveryModeBadge } from "@/components/course/course-delivery-mode-badge";
import type { EnrolledCourse } from "@/types/course";
import { formatProgressPercent } from "@/lib/format-progress-percent";
import type { EnrolledClassLabel } from "@/lib/class-selection";

/** Lớp của học viên trong khoá: đã vào lớp `name` (`ended` = lớp đã kết thúc), hoặc khoá có lớp mở mà chưa được xếp (`pending`). */
export type EnrolledCourseClassLabel = EnrolledClassLabel;

interface EnrolledCourseCardProps {
  course: EnrolledCourse;
  /** Vắng = khoá không có lớp (hoặc chưa biết): không hiện gì. */
  classLabel?: EnrolledCourseClassLabel | null;
  /** Ảnh LCP của trang (thẻ đầu tiên khi không có hero) cần `priority` để tải sớm. */
  priority?: boolean;
}

export function EnrolledCourseCard({ course, classLabel, priority = false }: EnrolledCourseCardProps) {
  const isEnrolled = course.progress === 0;

  return (
    <Link href={`/courses/${course.slug}`} className="group block">
      <div className="bg-card rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
        {/* Thumbnail */}
        <div className="relative aspect-[16/10] bg-muted">
          {course.thumbnail ? (
            <SafeImage
              src={course.thumbnail}
              alt={course.title}
              fill
              priority={priority}
              sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, (min-width: 640px) 50vw, 100vw"
              className="object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-700 to-gray-900">
              <span className="text-4xl font-bold text-white/30">
                {course.title.charAt(0)}
              </span>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4">
          {course.deliveryMode && <CourseDeliveryModeBadge mode={course.deliveryMode} size="sm" className="mb-2" />}
          <h3 className="font-semibold text-foreground line-clamp-2 group-hover:text-primary-600 transition-colors mb-2 dark:group-hover:text-primary-400">
            {course.title}
          </h3>

          {classLabel?.kind === "member" && (
            <p className="mb-2 truncate text-xs text-foreground/85">
              Lớp: {classLabel.name}
              {classLabel.ended && " (đã kết thúc)"}
            </p>
          )}
          {classLabel?.kind === "pending" && (
            // Badge là <div>: bọc <div>, không phải <p> (div trong p = lỗi hydration).
            <div className="mb-2">
              <Badge variant="secondary" className="border-0 bg-amber-100 text-xs text-amber-900">
                Chờ xếp lớp
              </Badge>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {course.totalLessons} bài học
            </span>
            <Badge
              variant={isEnrolled ? "secondary" : "default"}
              className={
                isEnrolled
                  ? "bg-green-100 text-green-700 border-0 text-xs dark:bg-green-500/15 dark:text-green-300"
                  : "bg-primary-100 text-primary-700 border-0 text-xs dark:bg-primary-500/15 dark:text-primary-300"
              }
            >
              {isEnrolled ? "Đã đăng ký" : formatProgressPercent(course.progress)}
            </Badge>
          </div>
        </div>
      </div>
    </Link>
  );
}
