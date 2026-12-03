"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  Search,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Input, ToggleGroup, ToggleGroupItem } from "@/components/ui";
import { cn } from "@/lib/utils";
import { studyTimestamp } from "@/lib/study-assist";
import { summarizeStudyReports } from "@/lib/study-report-summary";
import type { StudyReport, StudyScope } from "@/services/study-assist.service";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SessionAnalyticsReport } from "@/components/evaluations/session-analytics-report";
import { StudyClassHeatmap } from "./study-class-heatmap";

export function StudyReportDashboard({
  reports,
  compact = false,
  participantNames = {},
  scope,
}: {
  reports: StudyReport[];
  compact?: boolean;
  participantNames?: Record<string, string>;
  /** Có scope thì mở chi tiết học viên sẽ hiện thêm báo cáo tập trung riêng của học viên đó. */
  scope?: StudyScope;
}) {
  const summary = useMemo(() => summarizeStudyReports(reports), [reports]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const rows = useMemo(
    () =>
      reports
        .filter(
          (r) =>
            (r.user_name ?? participantNames[r.user_id] ?? r.user_id)
              .toLocaleLowerCase("vi")
              .includes(search.toLocaleLowerCase("vi")) &&
            (filter === "all" ||
              (filter === "review" &&
                r.comprehension_score !== null &&
                r.comprehension_score < 60) ||
              (filter === "late" && r.timed_out > 0))
        )
        .sort((a, b) => (a.user_name ?? a.user_id).localeCompare(b.user_name ?? b.user_id, "vi")),
    [reports, participantNames, filter, search]
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / 8));
  const currentPage = Math.min(page, pageCount - 1);
  const shown = rows.slice(currentPage * 8, currentPage * 8 + 8);
  const number = (v: number) => v.toLocaleString("vi-VN");
  const metrics = [
    {
      label: "Học viên đã học",
      value: number(summary.learners),
      suffix: "người",
      description: `${number(summary.answered)} câu hỏi đã phản hồi`,
      icon: Users,
      tone: "text-primary bg-primary/10",
    },
    {
      label: "Mức nắm bài",
      value: summary.comprehension ?? "—",
      suffix: "/100",
      description: `${summary.needsReview} học viên cần ôn thêm`,
      icon: BookOpen,
      tone: "text-emerald-700 bg-emerald-500/10 dark:text-emerald-400",
    },
    {
      label: "Phản hồi đúng hạn",
      value: summary.response ?? "—",
      suffix: "%",
      description: `${summary.timedOut} câu chưa trả lời kịp`,
      icon: ClipboardCheck,
      tone: "text-violet-700 bg-violet-500/10 dark:text-violet-400",
    },
    {
      label: "Thời gian ở tab",
      value: summary.presence ?? "—",
      suffix: "%",
      description: `${number(summary.rewinds)} lượt xem lại kiến thức`,
      icon: Activity,
      tone: "text-amber-700 bg-amber-500/10 dark:text-amber-400",
    },
  ];
  if (!summary.learners)
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center">
        <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Activity size={24} />
        </div>
        <h3 className="font-semibold">Sẵn sàng ghi nhận nhịp học</h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          Khi học viên xem bài hoặc trả lời quiz, các chỉ số tương tác và kiến thức cần ôn sẽ xuất
          hiện ở đây.
        </p>
      </div>
    );
  return (
    <div className="space-y-5">
      {reports.some((r) => r.is_demo) && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="shrink-0 whitespace-nowrap rounded-md border border-primary/20 bg-primary/5 px-2 py-0.5 font-medium text-primary">
            Dữ liệu demo
          </span>
          <span>Mô phỏng các nhịp học khác nhau để xem trước báo cáo.</span>
        </div>
      )}
      <div className={cn("grid gap-3", compact ? "grid-cols-2" : "grid-cols-2 xl:grid-cols-4")}>
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-muted-foreground">{metric.label}</p>
              <span className={cn("rounded-xl p-2", metric.tone)}>
                <metric.icon size={18} />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <strong
                className={cn(
                  "font-semibold tracking-tight tabular-nums",
                  compact ? "text-2xl" : "text-3xl"
                )}
              >
                {metric.value}
              </strong>
              <span className="text-sm text-muted-foreground">{metric.suffix}</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{metric.description}</p>
          </article>
        ))}
      </div>
      <div
        className={cn("grid gap-5", !compact && "xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]")}
      >
        <section className="min-w-0 rounded-2xl border border-border/70 bg-card p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">Nhịp học theo thời gian</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Tỷ lệ thời gian ở tab học của cả lớp
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary">
              <span className="size-2 rounded-full bg-primary" />Ở tab học
            </span>
          </div>
          <div
            className="mt-6 h-56 w-full min-w-0"
            role="img"
            aria-label={`Biểu đồ thời gian ở tab học, trung bình ${summary.presence ?? 0} phần trăm`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={summary.points}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                accessibilityLayer
              >
                <defs>
                  <linearGradient
                    id={compact ? "study-area-compact" : "study-area-full"}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="4 4" />
                <XAxis
                  dataKey="start"
                  tickFormatter={studyTimestamp}
                  minTickGap={40}
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  unit="%"
                  tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as
                      | { start: number; presence: number; rewinds: number; pauses: number }
                      | undefined;
                    return active && p ? (
                      <div className="rounded-xl border bg-card p-3 text-sm text-foreground shadow-lg">
                        <p className="font-semibold">
                          {studyTimestamp(p.start)} · {p.presence}% ở tab
                        </p>
                        <p className="mt-1 text-muted-foreground">
                          {p.rewinds} xem lại · {p.pauses} tạm dừng
                        </p>
                      </div>
                    ) : null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="presence"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2.5}
                  fill={`url(#${compact ? "study-area-compact" : "study-area-full"})`}
                  className="text-primary"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm text-muted-foreground">
            <span>Mỗi mốc tương ứng 30 giây bài học</span>
            <span className="font-medium text-foreground">
              {number(summary.pauses)} tạm dừng · {number(summary.rewinds)} xem lại
            </span>
          </div>
        </section>
        <section className="rounded-2xl border border-border/70 bg-card p-4 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="font-semibold">Kiến thức cần củng cố</h3>
              <p className="mt-1 text-sm text-muted-foreground">Ưu tiên theo kết quả câu hỏi</p>
            </div>
            <BookOpen size={18} className="text-muted-foreground" />
          </div>
          <div className="mt-5 space-y-5">
            {summary.topics.slice(0, 4).map((topic, i) => (
              <article key={topic.title}>
                <div className="flex items-start gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-sm font-medium text-muted-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-relaxed">{topic.title}</p>
                    <div className="mt-2 flex items-center justify-between text-sm text-muted-foreground">
                      <span>
                        {studyTimestamp(topic.start)} · {topic.answered} lượt
                      </span>
                      <span
                        className={
                          topic.accuracy < 60
                            ? "font-medium text-amber-700 dark:text-amber-400"
                            : "font-medium text-emerald-700 dark:text-emerald-400"
                        }
                      >
                        {topic.accuracy}% đúng
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          topic.accuracy < 60 ? "bg-amber-500" : "bg-emerald-500"
                        )}
                        style={{ width: `${topic.accuracy}%` }}
                      />
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
      <StudyClassHeatmap reports={reports} />
      <section className="overflow-hidden rounded-2xl border border-border/70 bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6">
          <div>
            <h3 className="font-semibold">
              Chi tiết học viên{" "}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                ({reports.length})
              </span>
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Tương tác và mức nắm bài được đánh giá riêng
            </p>
          </div>
          <Label className="relative block min-w-0 sm:w-56">
            <Search size={16} className="absolute left-3 top-3 z-10 text-muted-foreground" />
            <Input
              aria-label="Tìm học viên trong báo cáo"
              placeholder="Tìm tên học viên…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              className="rounded-xl bg-background pl-9 pr-3"
            />
          </Label>
        </div>
        <ToggleGroup
          type="single"
          value={filter}
          onValueChange={(next) => {
            // Bấm lại bộ lọc đang chọn thì Radix trả chuỗi rỗng: giữ nguyên bộ lọc.
            if (!next) return;
            setFilter(next);
            setPage(0);
          }}
          aria-label="Lọc học viên"
          className="flex-wrap justify-start border-b px-4 pb-3 sm:px-6"
        >
          {[
            { id: "all", label: "Tất cả" },
            { id: "review", label: "Cần ôn thêm" },
            { id: "late", label: "Có câu hết giờ" },
          ].map((tab) => (
            <ToggleGroupItem
              key={tab.id}
              value={tab.id}
              className="h-auto min-h-9 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
            >
              {tab.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="overflow-x-auto">
          <Table className="w-full min-w-[580px] text-left text-sm">
            <TableCaption className="sr-only">Kết quả ôn tập và tương tác từng học viên</TableCaption>
            <TableHeader className="bg-muted/40 text-muted-foreground">
              <TableRow>
                <TableHead className="px-5 py-3 font-medium">Học viên</TableHead>
                <TableHead className="px-4 py-3 font-medium">Nắm bài</TableHead>
                <TableHead className="px-4 py-3 font-medium">Ở tab</TableHead>
                <TableHead className="px-4 py-3 font-medium">Quiz đúng</TableHead>
                <TableHead className="px-4 py-3 font-medium">Trạng thái</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Chi tiết</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y">
              {shown.map((r) => {
                const name =
                  r.user_name ?? participantNames[r.user_id] ?? `Học viên ${r.user_id.slice(0, 6)}`;
                const needs = r.comprehension_score !== null && r.comprehension_score < 60;
                return (
                  <StudyReportRow
                    key={r.user_id}
                    row={r}
                    name={name}
                    needsReview={needs}
                    expanded={expanded === r.user_id}
                    scope={scope}
                    onToggle={() => setExpanded(expanded === r.user_id ? null : r.user_id)}
                  />
                );
              })}
            </TableBody>
          </Table>
          {!rows.length && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Không có học viên phù hợp với bộ lọc.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 text-sm text-muted-foreground">
          <span>
            Hiển thị {rows.length ? currentPage * 8 + 1 : 0}–
            {Math.min((currentPage + 1) * 8, rows.length)} / {rows.length} học viên
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
              className="h-auto px-3 py-1.5 text-sm"
            >
              Trước
            </Button>
            <span>
              {currentPage + 1}/{pageCount}
            </span>
            <Button
              type="button"
              variant="outline"
              disabled={currentPage >= pageCount - 1}
              onClick={() => setPage(currentPage + 1)}
              className="h-auto px-3 py-1.5 text-sm"
            >
              Tiếp
            </Button>
          </div>
        </div>
      </section>
      <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
        Dừng và xem lại là hành vi học bình thường. Tín hiệu thiết bị hỗ trợ nhắc học, không tự kết
        luận sự chăm chỉ hay thay đổi điểm chính thức.
      </p>
    </div>
  );
}

function StudyReportRow({
  row: r,
  name,
  needsReview,
  expanded,
  scope,
  onToggle,
}: {
  row: StudyReport;
  name: string;
  needsReview: boolean;
  expanded: boolean;
  scope?: StudyScope;
  onToggle: () => void;
}) {
  const initials = name
    .split(" ")
    .slice(-2)
    .map((w) => w[0])
    .join("");
  return (
    <>
      <TableRow className="transition-colors hover:bg-muted/30">
        <TableCell className="px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {initials}
            </span>
            <span className="font-medium">{name}</span>
          </div>
        </TableCell>
        <TableCell className="px-4 py-4">
          <div className="flex items-center gap-2">
            <strong className="tabular-nums">{r.comprehension_score ?? "—"}</strong>
            <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
              <span
                className={cn(
                  "block h-full rounded-full",
                  needsReview ? "bg-amber-500" : "bg-emerald-500"
                )}
                style={{ width: `${r.comprehension_score ?? 0}%` }}
              />
            </span>
          </div>
        </TableCell>
        <TableCell className="px-4 py-4 tabular-nums text-muted-foreground">
          {r.on_tab_percentage === null ? "—" : `${r.on_tab_percentage}%`}
        </TableCell>
        <TableCell className="px-4 py-4 tabular-nums">
          {r.correct}
          <span className="text-muted-foreground">/{r.answered}</span>
        </TableCell>
        <TableCell className="px-4 py-4">
          <Badge
            className={cn(
              "gap-1.5 whitespace-nowrap py-1",
              needsReview
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                : r.comprehension_score === null
                  ? "bg-muted text-muted-foreground"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
            )}
          >
            {needsReview ? <Clock3 size={12} /> : <CheckCircle2 size={12} />}
            {r.comprehension_score === null
              ? "Chưa có quiz"
              : needsReview
                ? "Cần ôn thêm"
                : "Đang nắm tốt"}
          </Badge>
        </TableCell>
        <TableCell className="pr-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Chi tiết kết quả ${name}`}
            aria-expanded={expanded}
            onClick={onToggle}
            className="h-auto w-auto p-2"
          >
            <ChevronDown
              size={16}
              className={cn("transition-transform", expanded && "rotate-180")}
            />
          </Button>
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/20 p-5">
            <div className="grid gap-3 md:grid-cols-2">
              {r.results.slice(-4).map((result) => (
                <article key={result.id} className="rounded-xl border bg-card p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    {studyTimestamp(result.question.source_start)} ·{" "}
                    {result.timed_out
                      ? "Hết thời gian"
                      : result.correct
                        ? "Trả lời đúng"
                        : "Cần xem lại"}
                  </p>
                  <p className="mt-1 text-sm font-medium">{result.question.question}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {result.question.explanation}
                  </p>
                </article>
              ))}
            </div>
            {scope && (
              <div className="mt-4">
                <SessionAnalyticsReport scope={scope} userId={r.user_id} />
              </div>
            )}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
