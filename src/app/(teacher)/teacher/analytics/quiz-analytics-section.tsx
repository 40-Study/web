"use client";

import { useMemo, useState } from "react";
import { ClipboardList, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RetryButton } from "@/components/common/retry-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMyQuizzes, useQuizQuestionStats, useQuizStatistics } from "@/hooks/queries/use-analytics";
import { isFeatureUnavailableError, type QuizQuestionStat } from "@/services/analytics.service";
import { formatDurationVi } from "@/lib/format-duration-vi";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** 0..1 -> "37,5%". */
function ratePercent(rate: number): string {
  return `${(rate * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

function numberVi(n: number): string {
  return n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
}

/** Câu sai nhiều nhất lên đầu; cùng tỷ lệ thì câu có nhiều lượt trả lời hơn (số liệu chắc hơn) lên trước. */
export function sortByWrongRate(items: QuizQuestionStat[]): QuizQuestionStat[] {
  return [...items].sort((a, b) => b.wrong_rate - a.wrong_rate || b.attempts - a.attempts);
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="mb-1 text-sm text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}

function QuestionStatsTable({ quizId }: { quizId: string }) {
  const { data, isLoading, isError, error, refetch } = useQuizQuestionStats(quizId);
  const rows = useMemo(() => sortByWrongRate(data ?? []), [data]);

  if (isLoading) {
    return (
      <div className="flex justify-center p-6">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Đang tải" />
      </div>
    );
  }
  if (isError && !data && isFeatureUnavailableError(error)) {
    return <p className="text-sm text-muted-foreground">Chưa có dữ liệu theo từng câu hỏi cho bài kiểm tra này.</p>;
  }
  if (isError && !data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
        <span>Không tải được số liệu theo câu hỏi.</span>
        <RetryButton onRetry={() => refetch()} />
      </div>
    );
  }
  // Refetch nền lỗi mà còn số liệu cũ: giữ bảng + báo "Thử lại" (Q10 #148 H1).
  const stale = isError ? <StaleDataNotice resourceLabel="số liệu theo câu hỏi" onRetry={() => refetch()} /> : null;
  if (rows.length === 0) {
    return (
      <>
        {stale}
        <p className="text-sm text-muted-foreground">Chưa có học viên nào trả lời bài kiểm tra này.</p>
      </>
    );
  }

  return (
    <div className="overflow-x-auto">
      {stale}
      <Table className="w-full text-sm" data-testid="question-stats">
        <TableHeader className="bg-muted/50 dark:bg-gray-900">
          <TableRow className="border-b text-left">
            <TableHead className="p-3 text-xs font-medium text-muted-foreground">CÂU HỎI</TableHead>
            <TableHead className="p-3 text-xs font-medium text-muted-foreground">LƯỢT TRẢ LỜI</TableHead>
            <TableHead className="p-3 text-xs font-medium text-muted-foreground">TỶ LỆ SAI</TableHead>
            <TableHead className="p-3 text-xs font-medium text-muted-foreground">ĐÚNG LẦN ĐẦU</TableHead>
            <TableHead className="p-3 text-xs font-medium text-muted-foreground">THỜI GIAN SUY NGHĨ TB</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((q) => (
            <TableRow key={q.question_id} className="border-b last:border-0">
              <TableCell className="max-w-xs p-3">
                <span className="line-clamp-2">{q.content}</span>
              </TableCell>
              <TableCell className="p-3">{q.attempts}</TableCell>
              <TableCell className="p-3">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-16 overflow-hidden rounded bg-muted dark:bg-gray-800" aria-hidden>
                    <div className="h-full bg-red-500 dark:bg-red-400" style={{ width: `${Math.round(q.wrong_rate * 100)}%` }} />
                  </div>
                  <span>{ratePercent(q.wrong_rate)}</span>
                </div>
              </TableCell>
              <TableCell className="p-3">{ratePercent(q.first_try_correct_rate)}</TableCell>
              <TableCell className="p-3">
                {q.avg_think_seconds === null ? "Chưa có dữ liệu" : formatDurationVi(Math.round(q.avg_think_seconds))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * G9: thống kê bài kiểm tra cho giảng viên. Tổng quan lấy từ GET /quizzes/:id/statistics (có sẵn); bảng theo câu lấy
 * từ GET /quizzes/:id/question-stats (contract C1, backend đang làm: 404/501 = "chưa có dữ liệu").
 */
export function QuizAnalyticsSection() {
  const [quizId, setQuizId] = useState("");
  const { data: quizzes, isLoading: loadingList, isError: listError, refetch: refetchList } = useMyQuizzes();
  const { data: stats, isLoading: loadingStats, isError: statsError, refetch: refetchStats } = useQuizStatistics(quizId);
  const listFailed = listError && !quizzes;
  const options = quizzes ?? [];

  return (
    <div className="space-y-6">
      <div className="max-w-md space-y-2">
        <Select value={quizId} onValueChange={setQuizId}>
          <SelectTrigger aria-label="Chọn bài kiểm tra" disabled={options.length === 0}>
            <SelectValue
              placeholder={
                loadingList
                  ? "Đang tải danh sách bài kiểm tra..."
                  : listFailed
                    ? "Không tải được danh sách bài kiểm tra"
                    : options.length === 0
                      ? "Bạn chưa tạo bài kiểm tra nào"
                      : "Chọn bài kiểm tra..."
              }
            />
          </SelectTrigger>
          <SelectContent className="max-w-[calc(100vw-1.5rem)] max-h-64 overflow-y-auto">
            {options.map((q) => (
              <SelectItem key={q.id} value={q.id}>
                {q.title} ({q.question_count} câu)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {listError && !listFailed && (
          <StaleDataNotice className="mb-0" resourceLabel="danh sách bài kiểm tra" onRetry={() => refetchList()} />
        )}
        {listFailed && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
            <span>Không tải được danh sách bài kiểm tra.</span>
            <RetryButton onRetry={() => refetchList()} />
          </div>
        )}
      </div>

      {!quizId && !listFailed && (
        <Card>
          <EmptyState
            icon={ClipboardList}
            title="Chưa chọn bài kiểm tra"
            description="Chọn một bài kiểm tra để xem câu sai nhiều nhất và tỷ lệ đúng lần đầu."
          />
        </Card>
      )}

      {quizId && loadingStats && (
        <div className="flex justify-center p-8">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-label="Đang tải" />
        </div>
      )}

      {quizId && !loadingStats && statsError && !stats && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          <span>Không tải được thống kê bài kiểm tra.</span>
          <RetryButton onRetry={() => refetchStats()} />
        </div>
      )}

      {quizId && stats && statsError && (
        <StaleDataNotice className="mb-0" resourceLabel="thống kê bài kiểm tra" onRetry={() => refetchStats()} />
      )}
      {quizId && stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Kpi label="Lượt làm bài" value={String(stats.total_attempts)} />
          <Kpi label="Điểm trung bình" value={numberVi(stats.average_score)} />
          <Kpi label="Cao nhất / thấp nhất" value={`${numberVi(stats.highest_score)} / ${numberVi(stats.lowest_score)}`} />
          <Kpi label="Tỷ lệ đạt" value={`${numberVi(stats.pass_rate)}%`} />
          <Kpi label="Thời gian làm TB" value={formatDurationVi(stats.average_time_seconds)} />
        </div>
      )}

      {quizId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Theo từng câu hỏi (sai nhiều nhất trước)</CardTitle>
          </CardHeader>
          <CardContent>
            <QuestionStatsTable quizId={quizId} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
