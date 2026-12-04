"use client";

import { Loader2, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";
import { useChildInsights } from "@/hooks/queries/use-parent-dashboard";
import type { InsightPeriod, InsightTrendMetric } from "@/services/parent-dashboard.service";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ChildSectionError } from "./child-section-error";
import { ChildPermissionDeniedNote, isChildPermissionDenied } from "./child-permission-denied-note";
import { PERIOD_NOUN, TREND_LABEL, bucketLabel, formatPercentVi } from "./child-analytics-format";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TREND_ICON = { up: TrendingUp, down: TrendingDown, flat: Minus } as const;

function TrendTile({
  label,
  metric,
  period,
  deniedText,
}: {
  label: string;
  metric: InsightTrendMetric;
  period: InsightPeriod;
  /** Có khi phụ huynh bị tắt quyền xem: backend trả null giống "không có dữ liệu", web nói đúng lý do. */
  deniedText?: string;
}) {
  const Icon = TREND_ICON[metric.trend] ?? Minus;
  return (
    <div className="rounded-lg border border-border/70 p-3 dark:border-gray-800" title={metric.formula}>
      <p className="text-xs text-muted-foreground dark:text-gray-400">{label}</p>
      <p className="text-2xl font-bold text-foreground dark:text-gray-100">
        {deniedText ? "—" : formatPercentVi(metric.value)}
      </p>
      {deniedText ? (
        <p className="text-xs text-muted-foreground dark:text-gray-400">{deniedText}</p>
      ) : metric.value === null ? (
        <p className="text-xs text-muted-foreground dark:text-gray-400">Chưa có dữ liệu trong kỳ</p>
      ) : (
        <p className="inline-flex items-center gap-1 text-xs text-muted-foreground dark:text-gray-300">
          <Icon className="h-3.5 w-3.5" aria-hidden />
          {TREND_LABEL[metric.trend]} so với {PERIOD_NOUN[period]} trước ({formatPercentVi(metric.previous)})
        </p>
      )}
    </div>
  );
}

function CountTile({ label, value, formula, tone }: { label: string; value: number; formula: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-border/70 p-3 dark:border-gray-800" title={formula}>
      <p className="text-xs text-muted-foreground dark:text-gray-400">{label}</p>
      <p className={cn("text-2xl font-bold text-foreground dark:text-gray-100", tone)}>{value}</p>
    </div>
  );
}

/**
 * G6/G8: xu hướng học tập của con theo kỳ (GET /parent/children/:id/insights, backend #163). Số liệu và câu nhận xét
 * do backend tính; web chỉ vẽ. Công thức của từng chỉ số hiện ở mục "Cách tính" để phụ huynh tự kiểm.
 */
export function ChildInsightsCard({
  childId,
  period,
  canViewGrades,
  canViewAttendance,
}: {
  childId: string;
  period: InsightPeriod;
  canViewGrades: boolean;
  canViewAttendance: boolean;
}) {
  const { data, isLoading, isError, error, refetch } = useChildInsights(childId, period);

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
      </div>
    );
  }
  if (isChildPermissionDenied(error)) return <ChildPermissionDeniedNote permission="progress" />;
  if (isError && !data) return <ChildSectionError label="xu hướng học tập" onRetry={() => refetch()} />;
  if (!data) return null;

  const { metrics } = data;
  const chartData = data.series.map((p) => ({
    label: bucketLabel(p.bucket_start),
    average_score: p.average_score,
    submitted_count: p.submitted_count,
  }));

  return (
    <section aria-labelledby="child-insights-heading" className="space-y-4">
      <h2 id="child-insights-heading" className="text-base font-semibold text-foreground dark:text-gray-100">
        Xu hướng học tập
      </h2>
      {isError && <StaleDataNotice resourceLabel="xu hướng học tập" onRetry={() => refetch()} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <TrendTile
          label="Điểm trung bình"
          metric={metrics.average_score}
          period={period}
          deniedText={canViewGrades ? undefined : "Bạn chưa được cấp quyền xem điểm"}
        />
        <CountTile label="Bài đã nộp" value={metrics.submitted_count.value} formula={metrics.submitted_count.formula} />
        <CountTile
          label="Quá hạn, chưa nộp"
          value={metrics.overdue_count.value}
          formula={metrics.overdue_count.formula}
          tone={metrics.overdue_count.value > 0 ? "text-red-700 dark:text-red-400" : undefined}
        />
        <TrendTile
          label="Chuyên cần"
          metric={metrics.attendance_rate}
          period={period}
          deniedText={canViewAttendance ? undefined : "Bạn chưa được cấp quyền xem điểm danh"}
        />
      </div>

      {chartData.length > 0 && (
        <div className="rounded-lg border border-border/70 p-3 dark:border-gray-800">
          <p className="mb-2 text-xs text-muted-foreground dark:text-gray-400">
            Cột: số bài đã nộp · Đường: điểm trung bình (%)
          </p>
          <div className="h-56" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="currentColor" className="text-muted-foreground" />
                <YAxis yAxisId="count" allowDecimals={false} tick={{ fontSize: 11 }} stroke="currentColor" className="text-muted-foreground" />
                <YAxis yAxisId="score" orientation="right" domain={[0, 100]} hide />
                <Tooltip />
                <Bar yAxisId="count" dataKey="submitted_count" name="Bài đã nộp" fill="#60a5fa" radius={[4, 4, 0, 0]} />
                <Line
                  yAxisId="score"
                  dataKey="average_score"
                  name="Điểm TB (%)"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  connectNulls={false}
                  dot
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {/* Bảng ẩn cho trình đọc màn hình (biểu đồ là aria-hidden) và để kiểm số liệu. */}
          <Table className="sr-only">
            <TableCaption>Số bài đã nộp và điểm trung bình theo từng mốc</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className="h-auto">Mốc</TableHead>
                <TableHead className="h-auto">Bài đã nộp</TableHead>
                <TableHead className="h-auto">Điểm trung bình</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {chartData.map((p) => (
                <TableRow key={p.label}>
                  <TableCell>{p.label}</TableCell>
                  <TableCell>{p.submitted_count}</TableCell>
                  <TableCell>{formatPercentVi(p.average_score)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {data.notes.length > 0 && (
        <ul className="space-y-1 text-sm text-foreground/85 dark:text-gray-300" data-testid="insight-notes">
          {data.notes.map((note) => (
            <li key={note} className="rounded-md bg-primary-50 px-3 py-2 dark:bg-primary-950/30">
              {note}
            </li>
          ))}
        </ul>
      )}

      <details className="text-xs text-muted-foreground dark:text-gray-400">
        <summary className="cursor-pointer select-none">Cách tính</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Điểm trung bình: {metrics.average_score.formula}</li>
          <li>Bài đã nộp: {metrics.submitted_count.formula}</li>
          <li>Quá hạn: {metrics.overdue_count.formula}</li>
          <li>Chuyên cần: {metrics.attendance_rate.formula}</li>
        </ul>
      </details>
    </section>
  );
}
