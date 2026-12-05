"use client";

import { useState } from "react";
import { CalendarCheck, ClipboardCheck, CircleDollarSign, GraduationCap, ListChecks } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QueryState } from "@/components/common/query-state";
import { useTeacherAnalyticsOverview } from "@/hooks/queries/use-teacher-analytics-overview";
import type { TeacherOverviewSummary } from "@/services/teacher-analytics-overview.service";
import { AssignmentSubmissionChart, AttendanceByClassChart, TopLessonsChart } from "./overview-activity-charts";
import { EnrollmentChart, QuizScoreChart, RevenueChart } from "./overview-trend-charts";
import { formatRate, formatVnd } from "./overview-format";

const MONTH_OPTIONS = [3, 6, 12] as const;

function Kpi({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">{label}</span>
          <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="truncate text-2xl font-bold">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function KpiRow({ s, months }: { s: TeacherOverviewSummary; months: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6" aria-label="Chỉ số chính">
      <Kpi icon={GraduationCap} label="Học viên" value={String(s.total_students)} hint={`${s.class_count} lớp`} />
      <Kpi icon={CalendarCheck} label="Có mặt" value={formatRate(s.attendance_rate)} hint={`${s.sessions_completed} buổi trong ${months} tháng`} />
      <Kpi icon={ClipboardCheck} label="Tỉ lệ nộp bài" value={formatRate(s.submission_rate)} hint={`Bài tập tạo trong ${months} tháng`} />
      <Kpi icon={ClipboardCheck} label="Nộp đúng hạn" value={formatRate(s.on_time_rate)} hint="Trên số bài đã nộp (lần nộp đầu)" />
      <Kpi icon={ListChecks} label="Điểm kiểm tra TB" value={s.quiz_average_percent == null ? "—" : `${Math.round(s.quiz_average_percent)}%`} hint={`${s.quiz_attempts} lượt làm chính thức`} />
      <Kpi icon={CircleDollarSign} label="Doanh thu" value={formatVnd(s.revenue_net)} hint={`Thực nhận ${months} tháng`} />
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Đang tải thống kê tổng quan">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-80 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

/** Tổng quan: 6 chỉ số + 6 biểu đồ từ một lần gọi GET /teacher/analytics/overview (chỉ dữ liệu của giảng viên đăng nhập). */
export function OverviewSection() {
  const [months, setMonths] = useState<number>(6);
  const query = useTeacherAnalyticsOverview(months);
  const data = query.data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Số liệu của các lớp và khoá học bạn phụ trách.</p>
        <Select value={String(months)} onValueChange={(v) => setMonths(Number(v))}>
          <SelectTrigger aria-label="Khoảng thời gian" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTH_OPTIONS.map((m) => (
              <SelectItem key={m} value={String(m)}>
                {m} tháng gần nhất
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={data !== undefined}
        onRetry={() => query.refetch()}
        loadingFallback={<OverviewSkeleton />}
      >
        {data?.summary && (
          <div className="space-y-6">
            <KpiRow s={data.summary} months={data.months} />
            <div className="grid gap-6 lg:grid-cols-2">
              <EnrollmentChart data={data.enrollment_trend ?? []} />
              <AttendanceByClassChart data={data.attendance_by_class ?? []} />
              <AssignmentSubmissionChart
                data={data.assignment_submissions ?? []}
                submissionRate={data.summary.submission_rate}
                onTimeRate={data.summary.on_time_rate}
              />
              <QuizScoreChart data={data.quiz_scores} />
              <RevenueChart data={data.revenue_by_month ?? []} />
              <TopLessonsChart data={data.top_lessons ?? []} />
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
