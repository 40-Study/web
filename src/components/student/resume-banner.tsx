"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Badge } from "@/components/ui/badge";
import type { CurrentCourse } from "@/types/student-dashboard";
import { formatProgressPercent } from "@/lib/format-progress-percent";

interface ResumeBannerProps {
  course: CurrentCourse;
}

export function ResumeBanner({ course }: ResumeBannerProps) {
  return (
    <div className="bg-card rounded-2xl p-8 shadow-sm">
      <div className="flex gap-8">
        {/* Left: Course Info */}
        <div className="flex-1">
          <Badge className="inline-block px-3 py-1 bg-primary-100 text-primary-700 text-xs font-semibold rounded-full mb-4 dark:bg-primary-500/15 dark:text-primary-300">
            KHOÁ HỌC ĐANG HỌC
          </Badge>

          <h2 className="text-2xl font-bold text-foreground mb-2">
            {course.title}{" "}
            <span className="text-primary-500">{course.highlightedText}</span>
          </h2>

          <p className="text-muted-foreground">{course.chapter}</p>
        </div>

        {/* Right: Progress */}
        <div className="w-80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">Tiến độ khoá học</span>
            <span className="text-sm font-semibold text-primary-600">
              {formatProgressPercent(course.progress)}
            </span>
          </div>

          <ProgressBar value={course.progress} variant="course" className="mb-4" />

          <Link
            href={`/learn/${course.slug}/${course.currentLessonId}`}
            className="flex items-center justify-center gap-2 w-full h-12 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl transition-colors"
          >
            Tiếp tục
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
