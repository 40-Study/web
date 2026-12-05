"use client";

import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { studyTimestamp } from "@/lib/study-assist";
import type { AttentionBin, QuizIntervention, StudyChapter } from "@/types/study-session-analytics";
import { ATTENTION_BIN_SECONDS, FOCUS_STATE_META, FOCUS_STATE_ORDER, stateRuns, timelinePoints } from "./session-analytics-math";

const AXIS_TICK = { fontSize: 12, fill: "hsl(var(--muted-foreground))" };

/**
 * Đường focus_score theo bin 30 giây, tô nền theo trạng thái, nhãn chương 5 phút và marker quiz bấm được.
 * Marker cũng có nút HTML bên dưới để thao tác bằng bàn phím và đọc bằng trình đọc màn hình.
 */
export function SessionFocusTimeline({
  bins,
  chapters,
  interventions,
  selectedQuizId,
  onSelectQuiz,
}: {
  bins: AttentionBin[];
  chapters: StudyChapter[];
  interventions: QuizIntervention[];
  selectedQuizId?: string | null;
  onSelectQuiz?: (id: string) => void;
}) {
  const data = timelinePoints(bins);
  const end = data.length ? data[data.length - 1].t + ATTENTION_BIN_SECONDS : ATTENTION_BIN_SECONDS;
  const sortedChapters = [...chapters].sort((a, b) => a.start - b.start);
  const sortedQuizzes = [...interventions].sort((a, b) => a.trigger_sec - b.trigger_sec);
  const markerY = (sec: number) => {
    const bin = [...data].reverse().find((d) => d.t <= sec && d.focus_score !== null);
    return bin?.focus_score ?? 100;
  };
  return (
    <section aria-label="Biểu đồ tập trung theo thời gian" className="min-w-0 rounded-2xl border border-border/70 bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Tập trung theo thời gian</h3>
          <p className="mt-1 text-sm text-muted-foreground">Mỗi điểm là 30 giây; nền màu thể hiện trạng thái</p>
        </div>
        <ul className="flex flex-wrap gap-3 text-xs">
          {FOCUS_STATE_ORDER.map((state) => (
            <li key={state} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm opacity-60" style={{ backgroundColor: FOCUS_STATE_META[state].color }} aria-hidden="true" />
              {FOCUS_STATE_META[state].label}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-5 h-64 w-full min-w-0" role="img" aria-label={`Điểm tập trung theo từng 30 giây, tổng ${bins.length} mốc`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 16, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="4 4" />
            {stateRuns(bins).map((run) => (
              <ReferenceArea
                key={`${run.start}-${run.state}`}
                x1={run.start}
                x2={run.end}
                fill={FOCUS_STATE_META[run.state].color}
                fillOpacity={0.14}
                strokeOpacity={0}
              />
            ))}
            <XAxis
              type="number"
              dataKey="t"
              domain={[0, end]}
              tickFormatter={studyTimestamp}
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={AXIS_TICK} axisLine={false} tickLine={false} width={32} />
            {sortedChapters.map((chapter, i) => (
              <ReferenceLine
                key={`chapter-${chapter.index}-${i}`}
                x={chapter.start}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="3 3"
                label={{ value: `C${i + 1}`, position: "insideTopLeft", fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
              />
            ))}
            <Tooltip
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as { t: number; focus_score: number | null; state: keyof typeof FOCUS_STATE_META | null } | undefined;
                return active && p && p.focus_score !== null && p.state ? (
                  <div className="rounded-xl border bg-card p-3 text-sm shadow-lg">
                    <p className="font-semibold">{studyTimestamp(p.t)} · {p.focus_score}/100</p>
                    <p className="text-muted-foreground">{FOCUS_STATE_META[p.state]?.label}</p>
                  </div>
                ) : null;
              }}
            />
            <Line type="monotone" dataKey="focus_score" connectNulls={false} stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} isAnimationActive={false} />
            {sortedQuizzes.map((qi) => (
              <ReferenceDot
                key={qi.id}
                x={qi.trigger_sec}
                y={markerY(qi.trigger_sec)}
                r={selectedQuizId === qi.id ? 8 : 6}
                fill="hsl(var(--primary))"
                stroke="#fff"
                strokeWidth={2}
                ifOverflow="extendDomain"
                style={{ cursor: "pointer" }}
                onClick={() => onSelectQuiz?.(qi.id)}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {sortedChapters.length > 0 && (
        <ol aria-label="Các chương" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {sortedChapters.map((chapter, i) => (
            <li key={`${chapter.index}-${i}`}>
              <span className="font-mono">C{i + 1} [{studyTimestamp(chapter.start)}]</span> {chapter.title}
            </li>
          ))}
        </ol>
      )}
      {sortedQuizzes.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
          <span className="text-muted-foreground">Quiz can thiệp:</span>
          {sortedQuizzes.map((qi) => (
            <Button
              key={qi.id}
              type="button"
              variant="outline"
              aria-pressed={selectedQuizId === qi.id}
              aria-label={`Xem quiz tại ${studyTimestamp(qi.trigger_sec)}`}
              onClick={() => onSelectQuiz?.(qi.id)}
              className={cn(
                "h-auto rounded-full px-3 py-1 font-mono text-xs shadow-none",
                selectedQuizId === qi.id && "border-primary bg-primary/10 text-primary hover:bg-primary/10"
              )}
            >
              [{studyTimestamp(qi.trigger_sec)}] {qi.correct}/{qi.total}
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
