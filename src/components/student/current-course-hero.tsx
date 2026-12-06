"use client";

import Link from "next/link";
import { SafeImage } from "@/components/ui/safe-image";
import { Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress-bar";
import { formatLessonProgress } from "@/lib/lesson-progress-label";
import type { EnrolledCourse } from "@/types/course";
import { formatProgressPercent } from "@/lib/format-progress-percent";
import { courseLearnHref } from "@/lib/course-learn-href";
import { Button } from "@/components/ui/button";

interface CurrentCourseHeroProps {
  course: EnrolledCourse;
  currentChapter?: string;
  nextLessonTitle?: string;
}

export function CurrentCourseHero({
  course,
  currentChapter,
  nextLessonTitle,
}: CurrentCourseHeroProps) {

  return (
    <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 shadow-lg">
      {/* Background image with overlay */}
      {course.thumbnail && (
        <div className="absolute inset-0">
          <SafeImage
            src={course.thumbnail}
            alt=""
            fill
            // Hero nằm ở cột chính (≈2/3 từ lg), không phủ cả viewport; và là ảnh LCP của trang nên `priority` (QA3 Q21).
            sizes="(min-width: 1024px) 66vw, 100vw"
            priority
            className="object-cover opacity-30"
            fallback={<></>}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-gray-900/90 via-gray-900/70 to-transparent" />
        </div>
      )}

      {/* Content */}
      <div className="relative p-6 md:p-8">
        {/* Tags */}
        <div className="flex flex-wrap gap-2 mb-4">
          {course.category && (
            <Badge variant="secondary" className="bg-gray-700/80 text-gray-200 border-0">
              {course.category.name}
            </Badge>
          )}
          {currentChapter && (
            <Badge className="bg-primary-600 text-white border-0">
              {currentChapter}
            </Badge>
          )}
        </div>

        {/* Title */}
        <h2 className="text-xl md:text-2xl font-bold text-white mb-3 max-w-xl">
          {course.title}
        </h2>

        {/* Description */}
        {course.description && (
          <p className="text-sm text-gray-300 mb-6 max-w-lg line-clamp-2">
            {course.description}
          </p>
        )}

        {/* Progress section */}
        <div className="bg-white rounded-xl p-4 md:p-5 max-w-2xl flex flex-col md:flex-row md:items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-600">Tiến độ khoá học: {formatProgressPercent(course.progress)}</span>
              <span className="text-sm font-semibold text-primary-600">
                {formatLessonProgress(course.completedLessons, course.totalLessons)}
              </span>
            </div>
            <ProgressBar value={course.progress} variant="course" className="mb-2" />
            {nextLessonTitle && (
              <p className="text-xs text-gray-500">
                Bài học tiếp theo: &quot;{nextLessonTitle}&quot;
              </p>
            )}
          </div>

          <Button asChild size="lg" className="gap-2 rounded-xl px-6 py-3 font-semibold">
            <Link href={courseLearnHref(course.slug)}>
              Tiếp tục học ngay
              <Play className="w-4 h-4 fill-current" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
