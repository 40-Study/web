"use client";

import { useMemo, useState } from "react";
import { Film, Loader2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RetryButton } from "@/components/common/retry-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMyCourses } from "@/hooks/queries/use-courses";
import { useSections } from "@/hooks/queries/use-sections";
import { useLessons } from "@/hooks/queries/use-lessons";
import { useRewindHeatmap } from "@/hooks/queries/use-analytics";
import { isFeatureUnavailableError, type RewindHeatmapDTO } from "@/services/analytics.service";
import { StaleDataNotice } from "@/components/common/stale-data-notice";

/** 125 -> "02:05"; >= 1 giờ -> "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Ba đoạn bị tua lại nhiều nhất (bỏ đoạn 0 lượt), nhiều nhất trước; cùng số lượt thì đoạn sớm hơn trước. */
export function topRewindBuckets(buckets: RewindHeatmapDTO["buckets"], limit = 3): RewindHeatmapDTO["buckets"] {
  return buckets
    .filter((b) => b.rewind_count > 0)
    .sort((a, b) => b.rewind_count - a.rewind_count || a.from_seconds - b.from_seconds)
    .slice(0, limit);
}

function PickerSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; title: string }[];
  placeholder: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} disabled={options.length === 0}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-w-[calc(100vw-1.5rem)] max-h-64 overflow-y-auto">
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function HeatmapResult({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { data, isLoading, isError, error, refetch } = useRewindHeatmap(courseId, lessonId);
  const top = useMemo(() => topRewindBuckets(data?.buckets ?? []), [data]);
  const chartData = useMemo(
    () => (data?.buckets ?? []).map((b) => ({ label: formatClock(b.from_seconds), rewind_count: b.rewind_count })),
    [data],
  );

  if (isLoading) {
    return (
      <div className="flex justify-center p-6">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Đang tải" />
      </div>
    );
  }
  if (isError && !data && isFeatureUnavailableError(error)) {
    return <p className="text-sm text-muted-foreground">Chưa có dữ liệu tua lại cho bài học này.</p>;
  }
  if (isError && !data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
        <span>Không tải được dữ liệu tua lại.</span>
        <RetryButton onRetry={() => refetch()} />
      </div>
    );
  }
  // Refetch nền lỗi mà còn số liệu cũ: giữ + báo "Thử lại" (Q10 #148 H1).
  const stale = isError ? <StaleDataNotice resourceLabel="dữ liệu tua lại" onRetry={() => refetch()} /> : null;
  if (!data || top.length === 0) {
    return (
      <>
        {stale}
        <p className="text-sm text-muted-foreground">Chưa có học viên nào tua lại video của bài học này.</p>
      </>
    );
  }

  return (
    <div className="space-y-4">
      {stale}
      <div>
        <p className="mb-2 text-sm font-medium">Đoạn bị tua lại nhiều nhất</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm" data-testid="rewind-top">
          {top.map((b) => (
            <li key={b.from_seconds}>
              {formatClock(b.from_seconds)}–{formatClock(b.to_seconds)}: {b.rewind_count} lượt tua lại
            </li>
          ))}
        </ol>
      </div>
      <div className="h-56" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-gray-200 dark:stroke-gray-700" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="currentColor" className="text-muted-foreground" />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="currentColor" className="text-muted-foreground" />
            <Tooltip />
            <Bar dataKey="rewind_count" name="Lượt tua lại" fill="#f97316" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">
        Video dài {formatClock(data.duration_seconds)}. Một lượt tua lại là khi học viên kéo thanh thời gian lùi về trước;
        đoạn được tua lại nhiều thường là đoạn khó hiểu.
      </p>
    </div>
  );
}

/**
 * G9: đoạn video học viên tua lại nhiều (contract C1 `GET /teacher/courses/:courseId/rewind-heatmap?lesson_id=`,
 * backend đang làm: 404/501 = "chưa có dữ liệu"). Chọn khoá → chương → bài, dùng lại hook khoá/chương/bài có sẵn.
 */
export function RewindHeatmapSection() {
  const [courseId, setCourseId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const { data: courses, isError: coursesError, refetch: refetchCourses } = useMyCourses();
  const { data: sections } = useSections(courseId);
  const { data: lessons } = useLessons(courseId, sectionId);

  return (
    <div className="space-y-6">
      <div className="grid max-w-3xl gap-3 sm:grid-cols-3">
        <PickerSelect
          label="Chọn khoá học"
          value={courseId}
          onChange={(v) => {
            setCourseId(v);
            setSectionId("");
            setLessonId("");
          }}
          options={(courses ?? []).map((c) => ({ id: c.id, title: c.title }))}
          placeholder="Chọn khoá học..."
        />
        <PickerSelect
          label="Chọn chương"
          value={sectionId}
          onChange={(v) => {
            setSectionId(v);
            setLessonId("");
          }}
          options={(sections ?? []).map((s) => ({ id: s.id, title: s.title }))}
          placeholder="Chọn chương..."
        />
        <PickerSelect
          label="Chọn bài học"
          value={lessonId}
          onChange={setLessonId}
          options={(lessons ?? []).map((l) => ({ id: l.id, title: l.title }))}
          placeholder="Chọn bài học..."
        />
      </div>
      {coursesError && courses && (
        <StaleDataNotice className="mb-0" resourceLabel="danh sách khoá học" onRetry={() => refetchCourses()} />
      )}
      {coursesError && !courses && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          <span>Không tải được danh sách khoá học.</span>
          <RetryButton onRetry={() => refetchCourses()} />
        </div>
      )}

      {!lessonId ? (
        <Card>
          <EmptyState
            icon={Film}
            title="Chưa chọn bài học"
            description="Chọn khoá, chương và bài học có video để xem đoạn học viên tua lại nhiều."
          />
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đoạn video học viên tua lại</CardTitle>
          </CardHeader>
          <CardContent>
            <HeatmapResult courseId={courseId} lessonId={lessonId} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
