"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { InsightPeriod } from "@/services/parent-dashboard.service";
import { PERIOD_OPTIONS } from "./child-analytics-format";
import { ChildInsightsCard } from "./child-insights-card";
import { ChildFocusCard } from "./child-focus-card";
import { ChildAiReportCard } from "./child-ai-report-card";
import { ChildRecommendedCourses } from "./child-recommended-courses";

/**
 * Tab "Phân tích" của trang chi tiết con: xu hướng (insights), mức tập trung, báo cáo nhận xét và khoá gợi ý. Một bộ
 * chọn kỳ (7/30 ngày) dùng chung cho ba khối có kỳ; khoá gợi ý không theo kỳ.
 */
export function ChildAnalyticsTab({
  childId,
  canViewGrades,
  canViewAttendance,
}: {
  childId: string;
  canViewGrades: boolean;
  canViewAttendance: boolean;
}) {
  const [period, setPeriod] = useState<InsightPeriod>("week");

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Kỳ thống kê" className="inline-flex rounded-lg border p-0.5 dark:border-gray-700">
        {PERIOD_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={period === opt.value}
            onClick={() => setPeriod(opt.value)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              period === opt.value
                ? "bg-primary-600 text-white"
                : "text-muted-foreground hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <ChildInsightsCard
        childId={childId}
        period={period}
        canViewGrades={canViewGrades}
        canViewAttendance={canViewAttendance}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChildFocusCard childId={childId} period={period} />
        <ChildAiReportCard childId={childId} period={period} />
      </div>
      <ChildRecommendedCourses childId={childId} />
    </div>
  );
}
