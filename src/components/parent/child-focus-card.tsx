"use client";

import { Loader2 } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useChildFocus } from "@/hooks/queries/use-parent-dashboard";
import { isFeatureUnavailableError } from "@/services/analytics.service";
import type { InsightPeriod } from "@/services/parent-dashboard.service";
import { formatStudyMinutes } from "@/lib/format-study-time";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ChildSectionError } from "./child-section-error";
import { bucketLabel } from "./child-analytics-format";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * G7: mức tập trung theo ngày/tuần (contract C1 `GET /parent/children/:id/focus`, điểm 0..100 tính theo luật ở
 * backend từ hành vi xem bài). Route đang làm song song: 404/501/503 hiện "chưa có dữ liệu", không báo lỗi đỏ.
 */
export function ChildFocusCard({ childId, period }: { childId: string; period: InsightPeriod }) {
  const { data, isLoading, isError, error, refetch } = useChildFocus(childId, period);

  const heading = (
    <h2 id="child-focus-heading" className="text-base font-semibold text-foreground dark:text-gray-100">
      Mức tập trung khi học
    </h2>
  );

  let body: React.ReactNode;
  // Refetch nền lỗi mà còn số liệu cũ: giữ biểu đồ + báo "Thử lại" (Q10 #148 H1).
  let stale: React.ReactNode = null;
  if (isLoading) {
    body = (
      <div className="flex justify-center py-6">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
      </div>
    );
  } else if (isError && !data && isFeatureUnavailableError(error)) {
    body = <EmptyNote text="Chưa có dữ liệu tập trung. Số liệu sẽ hiện khi con học bài video trên hệ thống." />;
  } else if (isError && !data) {
    body = <ChildSectionError label="mức tập trung" onRetry={() => refetch()} />;
  } else {
    stale = isError ? <StaleDataNotice resourceLabel="mức tập trung" onRetry={() => refetch()} /> : null;
    const points = (data?.series ?? []).map((p) => ({
      label: bucketLabel(p.bucket_start),
      focus_score: p.focus_score,
      study_minutes: p.study_minutes,
    }));
    const hasScore = points.some((p) => p.focus_score !== null);
    body = !hasScore ? (
      <EmptyNote text="Chưa có phiên học đủ dài trong kỳ này để tính mức tập trung." />
    ) : (
      <>
        <div className="h-48" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="currentColor" className="text-muted-foreground" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="currentColor" className="text-muted-foreground" />
              <Tooltip />
              <Line dataKey="focus_score" name="Điểm tập trung" stroke="#8b5cf6" strokeWidth={2} connectNulls={false} dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <Table className="sr-only">
          <TableCaption>Điểm tập trung (0 đến 100) và thời gian học theo từng mốc</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="h-auto">Mốc</TableHead>
              <TableHead className="h-auto">Điểm tập trung</TableHead>
              <TableHead className="h-auto">Thời gian học</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {points.map((p) => (
              <TableRow key={p.label}>
                <TableCell>{p.label}</TableCell>
                <TableCell>{p.focus_score === null ? "Không có" : p.focus_score}</TableCell>
                <TableCell>{formatStudyMinutes(p.study_minutes)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="mt-2 text-xs text-muted-foreground dark:text-gray-400">
          Điểm 0–100 tính tự động theo quy tắc từ hành vi khi xem bài video (thời gian xem, chuyển tab, ngừng thao tác).
        </p>
      </>
    );
  }

  return (
    <section
      aria-labelledby="child-focus-heading"
      className="rounded-lg border border-border/70 p-3 dark:border-gray-800"
    >
      {heading}
      <div className="mt-3">
        {stale}
        {body}
      </div>
    </section>
  );
}

function EmptyNote({ text }: { text: string }) {
  return <p className="py-4 text-center text-sm text-muted-foreground dark:text-gray-400">{text}</p>;
}
