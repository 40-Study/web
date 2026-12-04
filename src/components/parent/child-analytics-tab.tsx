"use client";

import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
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
      <ToggleGroup
        type="single"
        value={period}
        // Radix trả "" khi bấm lại mục đang chọn: giữ nguyên kỳ hiện tại như nhóm radio cũ.
        onValueChange={(value) => value && setPeriod(value as InsightPeriod)}
        aria-label="Kỳ thống kê"
        className="inline-flex justify-start gap-0 rounded-lg border p-0.5 dark:border-gray-700"
      >
        {PERIOD_OPTIONS.map((opt) => (
          <ToggleGroupItem
            key={opt.value}
            value={opt.value}
            className="h-auto rounded-md px-3 py-1.5 text-muted-foreground data-[state=on]:bg-primary-600 data-[state=on]:text-white dark:text-gray-300"
          >
            {opt.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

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
