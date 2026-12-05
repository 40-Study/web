import { useQuery } from "@tanstack/react-query";
import { teacherAnalyticsOverviewService } from "@/services/teacher-analytics-overview.service";

export const teacherAnalyticsOverviewKeys = {
  overview: (months: number) => ["analytics", "teacher-overview", months] as const,
};

/** Tổng quan thống kê của giảng viên (nhiều biểu đồ trong một lần gọi). */
export function useTeacherAnalyticsOverview(months: number) {
  return useQuery({
    queryKey: teacherAnalyticsOverviewKeys.overview(months),
    queryFn: () => teacherAnalyticsOverviewService.get(months),
    staleTime: 60_000,
  });
}
