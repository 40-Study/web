"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/errors";
import {
  studyAssistService,
  type SessionAnalytics,
  type StudyScope,
} from "@/services/study-assist.service";
import { SessionFocusTimeline } from "./session-focus-timeline";
import { SessionKpiStrip } from "./session-kpi-strip";
import { SessionQuizDetails } from "./session-quiz-details";
import { SessionStateDistribution } from "./session-state-distribution";
import { isCameraOff } from "./session-analytics-math";

/** Bốn khối biểu đồ của một buổi học (dữ liệu đã tải). Tách khỏi phần tải để test và tái dùng. */
export function SessionAnalyticsView({
  analytics,
  onSeek,
}: {
  analytics: SessionAnalytics;
  onSeek?: (seconds: number) => void;
}) {
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const bins = analytics.attention_bins ?? [];
  const interventions = analytics.quiz_interventions ?? [];
  if (!bins.length && !interventions.length) {
    return (
      <p role="status" className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Chưa có dữ liệu tập trung cho buổi học này. Biểu đồ sẽ xuất hiện sau khi buổi học có đủ tín hiệu.
      </p>
    );
  }
  const toggle = (id: string) => setSelectedQuizId((current) => (current === id ? null : id));
  return (
    <div className="space-y-4" data-testid="session-analytics">
      <SessionKpiStrip kpis={analytics.kpis} cameraOff={isCameraOff(bins, analytics.kpis)} />
      <SessionFocusTimeline
        bins={bins}
        chapters={analytics.chapters ?? []}
        interventions={interventions}
        selectedQuizId={selectedQuizId}
        onSelectQuiz={toggle}
      />
      <SessionStateDistribution bins={bins} />
      <SessionQuizDetails
        interventions={interventions}
        selectedQuizId={selectedQuizId}
        onSelectQuiz={toggle}
        onSeek={onSeek}
      />
    </div>
  );
}

/** Tải báo cáo tập trung của một buổi (`GET /study-assist/session-analytics`) rồi hiện bốn khối biểu đồ. */
export function SessionAnalyticsReport({
  scope,
  userId,
  onSeek,
}: {
  scope: StudyScope;
  /** Chỉ cần khi giáo viên hoặc phụ huynh xem một học viên cụ thể. */
  userId?: string;
  onSeek?: (seconds: number) => void;
}) {
  const scopeKey = scope.lesson_id ?? scope.session_id;
  const query = useQuery({
    queryKey: ["study-session-analytics", scopeKey, userId ?? "self"],
    queryFn: ({ signal }) => studyAssistService.getSessionAnalytics(scope, userId, signal),
    staleTime: 60_000,
    retry: false,
  });
  if (query.isLoading) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Đang tải báo cáo tập trung…
      </div>
    );
  }
  if (query.isError || !query.data) {
    const hidden = query.error instanceof ApiError && [403, 404].includes(query.error.status);
    return (
      <p role={hidden ? "status" : "alert"} className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        {hidden ? "Chưa có báo cáo tập trung cho buổi học này." : "Không tải được báo cáo tập trung."}{" "}
        {!hidden && (
          <Button type="button" variant="link" onClick={() => void query.refetch()} className="h-auto p-0 text-[length:inherit] underline">
            Thử lại
          </Button>
        )}
      </p>
    );
  }
  return <SessionAnalyticsView analytics={query.data} onSeek={onSeek} />;
}
