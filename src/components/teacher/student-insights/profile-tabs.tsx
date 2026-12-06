"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QueryState } from "@/components/common/query-state";
import {
  useStudentAssignmentsTab,
  useStudentAttendanceTab,
  useStudentEvaluationsTab,
  useStudentGradesTab,
  useStudentProgressTab,
} from "@/hooks/queries/use-student-insights";
import { formatScoreOutOf, formatScoreVi } from "@/lib/format-score-vi";
import { formatStudyTime } from "@/lib/format-study-time";
import { formatAvgScore, formatInactiveDays, formatRate } from "@/lib/student-insight";
import { formatVnDate, formatVnDateOnly, formatVnDateTime } from "@/lib/vn-datetime";
import { cn } from "@/lib/utils";
import { ABSENCE_STATUS_LABEL, type AbsenceRequestStatus } from "@/services/absence-request.service";
import type {
  LearningStreak,
  ProfileAssignmentStatus,
  ProfileAttendance,
  StudentProfileClass,
  StudentProfileSession,
} from "@/services/student-insight.service";

const RED = "text-red-700 dark:text-red-400";
const AMBER = "text-amber-700 dark:text-amber-400";
const PAGE_SIZE = 20;

/** Một chỉ số lớn, ngăn bằng đường kẻ dọc (không ô màu). */
function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: string }) {
  return (
    <div className="border-l px-5 first:border-l-0 first:pl-0 sm:px-7">
      <div className={cn("text-3xl font-bold leading-9 tabular-nums", tone)}>{value}</div>
      <div className="text-[13px] text-muted-foreground">{label}</div>
    </div>
  );
}

function SectionHead({ id, title, aside }: { id?: string; title: string; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 border-b pb-2.5">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {aside && <span className="text-[13px] text-muted-foreground">{aside}</span>}
    </div>
  );
}

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-1">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Trang trước">
        ‹
      </Button>
      <span className="px-2 text-sm text-muted-foreground">
        {page}/{pages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Trang sau">
        ›
      </Button>
    </div>
  );
}

// ─── Tổng quan ──────────────────────────────────────────────────────────────

/** Số lớp hiện sẵn ở tab Tổng quan; còn lại mở bằng nút "Xem thêm". */
const OVERVIEW_CLASS_LIMIT = 5;

/** Lớp có số liệu (đã điểm danh, có bài đến hạn hoặc đang có cảnh báo) lên trước lớp chưa có gì, giữ thứ tự gốc. */
function hasActivity(c: StudentProfileClass) {
  const m = c.metrics;
  return c.open_alerts.length > 0 || m.attended_sessions + m.absent_sessions > 0 || m.due_assignments > 0;
}

export function OverviewTab({ classes, streak }: { classes: StudentProfileClass[]; streak: LearningStreak }) {
  const [showAll, setShowAll] = useState(false);
  const ordered = [...classes.filter(hasActivity), ...classes.filter((c) => !hasActivity(c))];
  const hidden = ordered.length - OVERVIEW_CLASS_LIMIT;
  const visible = showAll || hidden <= 0 ? ordered : ordered.slice(0, OVERVIEW_CLASS_LIMIT);
  return (
    <div className="space-y-8">
      {visible.map((c) => {
        const m = c.metrics;
        const attended = m.attended_sessions;
        const recorded = m.attended_sessions + m.absent_sessions;
        const flagged = (signal: string) => c.open_alerts.some((a) => a.signal === signal);
        return (
          <section key={c.class.id} aria-labelledby={`ov-${c.class.id}`}>
            <h2 id={`ov-${c.class.id}`} className={cn("mb-2 text-sm font-semibold", classes.length === 1 && "sr-only")}>
              {c.class.name}
              {c.class.course_title ? ` · ${c.class.course_title}` : ""}
            </h2>
            <div className="flex flex-wrap items-end gap-y-4">
              <Stat
                value={formatRate(m.attendance_rate)}
                label={`chuyên cần (${attended}/${recorded} buổi)`}
                tone={flagged("absent_streak") ? RED : undefined}
              />
              <Stat
                value={formatRate(m.submission_rate)}
                label={`tỉ lệ nộp (${m.submitted_assignments}/${m.due_assignments} bài)`}
                tone={flagged("missed_assignments") ? RED : undefined}
              />
              <Stat
                value={formatAvgScore(m.avg_score)}
                label={`điểm TB /10 (${m.graded_assignments} bài đã chấm)`}
                tone={flagged("score_drop") ? RED : undefined}
              />
            </div>
          </section>
        );
      })}
      {hidden > 0 && (
        <Button type="button" variant="outline" size="sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Thu gọn" : `Xem thêm ${hidden} lớp`}
        </Button>
      )}
      <section aria-labelledby="ov-streak">
        <h2 id="ov-streak" className="sr-only">
          Chuỗi ngày học
        </h2>
        <div className="flex flex-wrap items-end gap-y-4">
          <Stat
            value={
              <>
                {streak.current_streak} <small className="text-base font-medium text-muted-foreground">ngày</small>
              </>
            }
            label={`chuỗi học · dài nhất ${streak.longest_streak}`}
          />
          <Stat value={formatInactiveDays(streak.inactive_days)} label="lần học gần nhất" />
        </div>
        {streak.last_7_days.length > 0 && (
          <p className="mt-3 text-[13px] text-muted-foreground">
            7 ngày qua: học {streak.last_7_days.filter((d) => d.active).length}/{streak.last_7_days.length} ngày.
          </p>
        )}
      </section>
    </div>
  );
}

// ─── Bài tập ────────────────────────────────────────────────────────────────

const ASSIGNMENT_STATUS: Record<ProfileAssignmentStatus, { label: string; tone?: string }> = {
  submitted: { label: "Đã nộp" },
  late: { label: "Nộp muộn", tone: AMBER },
  missed: { label: "Quá hạn, chưa nộp", tone: RED },
  pending: { label: "Chưa tới hạn", tone: "text-muted-foreground" },
  not_required: { label: "Không tính (giao trước khi vào lớp)", tone: "text-muted-foreground" },
};

export function AssignmentsTab({ studentId }: { studentId: string }) {
  const [page, setPage] = useState(1);
  const query = useStudentAssignmentsTab(studentId, { page, page_size: PAGE_SIZE });
  const items = query.data?.items ?? [];
  return (
    <div>
      <p className="mb-3 text-[13px] text-muted-foreground">
        Chỉ xem. Để chấm, gia hạn hay nhắc nộp, mở bài trong trang Bài tập.
      </p>
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={query.data !== undefined}
        isEmpty={items.length === 0}
        emptyTitle="Chưa có bài tập"
        emptyDescription="Bài tập của các lớp học viên đang học sẽ hiện ở đây."
        onRetry={() => query.refetch()}
      >
        <Table className="min-w-[720px]">
          <TableCaption className="sr-only">Bài tập của học viên</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Bài tập</TableHead>
              <TableHead scope="col">Hạn</TableHead>
              <TableHead scope="col">Trạng thái</TableHead>
              <TableHead scope="col" className="text-right">
                Điểm (/10)
              </TableHead>
              <TableHead scope="col">
                <span className="sr-only">Liên kết</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((a) => {
              const status = ASSIGNMENT_STATUS[a.status] ?? { label: a.status };
              return (
                <TableRow key={`${a.assignment_id}:${a.class.id}`}>
                  <TableCell>
                    {a.title}
                    <div className="text-xs text-muted-foreground">{a.class.name}</div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{a.deadline ? formatVnDateTime(a.deadline) : "Không hạn"}</TableCell>
                  <TableCell className={status.tone}>{status.label}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", a.best_score === null && "text-muted-foreground")}>
                    {formatAvgScore(a.best_score)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Link
                      href={`/teacher/assignments/${a.assignment_id}`}
                      className="text-primary-600 hover:underline dark:text-primary-400"
                      aria-label={`Mở bài ${a.title} trong Bài tập`}
                    >
                      Mở trong Bài tập →
                    </Link>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <Pager page={page} total={query.data?.total ?? 0} onPage={setPage} />
      </QueryState>
    </div>
  );
}

// ─── Điểm danh ──────────────────────────────────────────────────────────────

function attendanceLabel(s: StudentProfileSession): { label: ReactNode; tone?: string } {
  if (s.session_status === "cancelled") return { label: "Buổi đã huỷ", tone: "text-muted-foreground" };
  const map: Record<ProfileAttendance, { label: ReactNode; tone?: string }> = {
    present: { label: "Có mặt" },
    late: {
      label: (
        <>
          Có mặt{" "}
          <span className="text-[13px] text-muted-foreground">
            · vào muộn{s.late_minutes > 0 ? ` ${s.late_minutes} phút` : ""}
          </span>
        </>
      ),
    },
    absent: { label: "Vắng", tone: RED },
    excused: { label: "Vắng có phép", tone: AMBER },
    not_recorded: { label: "Chưa điểm danh", tone: "text-muted-foreground" },
  };
  return map[s.attendance] ?? { label: s.attendance };
}

function absenceStatusLabel(status: string) {
  return ABSENCE_STATUS_LABEL[status as AbsenceRequestStatus] ?? status;
}

export function AttendanceTab({ studentId }: { studentId: string }) {
  const [page, setPage] = useState(1);
  const query = useStudentAttendanceTab(studentId, { page, page_size: PAGE_SIZE });
  const items = query.data?.items ?? [];
  const summary = query.data?.summary;
  const requests = items.flatMap((s) => s.absence_requests.map((r) => ({ session: s, request: r })));

  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      hasData={query.data !== undefined}
      isEmpty={items.length === 0}
      emptyTitle="Chưa có buổi học nào"
      emptyDescription="Các buổi đã tới ngày sẽ hiện ở đây cùng trạng thái điểm danh."
      onRetry={() => query.refetch()}
    >
      {summary && (
        <ul className="mb-2 flex flex-wrap gap-x-[18px] gap-y-1 text-[13px] text-muted-foreground" aria-label="Tổng hợp điểm danh">
          <li>
            <b className="font-semibold text-foreground">{summary.attended_sessions}</b> có mặt
          </li>
          <li>
            <b className="font-semibold text-foreground">{summary.absent_sessions}</b> vắng
          </li>
          <li>
            <b className="font-semibold text-foreground">{summary.excused_sessions}</b> vắng có phép
          </li>
          <li>chuyên cần {formatRate(summary.attendance_rate)}</li>
        </ul>
      )}
      <Table className="min-w-[640px]">
        <TableCaption className="sr-only">Điểm danh</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Ngày</TableHead>
            <TableHead scope="col">Buổi</TableHead>
            <TableHead scope="col">Trạng thái</TableHead>
            <TableHead scope="col">Ghi chú</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((s) => {
            const st = attendanceLabel(s);
            const req = s.absence_requests[0];
            return (
              <TableRow key={s.session_id}>
                <TableCell className="whitespace-nowrap">{formatVnDateOnly(s.date)}</TableCell>
                <TableCell>
                  Buổi {s.session_number}
                  {s.topic ? ` · ${s.topic}` : ""}
                  <div className="text-xs text-muted-foreground">{s.class.name}</div>
                </TableCell>
                <TableCell className={st.tone}>{st.label}</TableCell>
                <TableCell className={req ? undefined : "text-muted-foreground"}>
                  {req ? `Đơn xin nghỉ: ${absenceStatusLabel(req.status).toLowerCase()}` : "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pager page={page} total={query.data?.total ?? 0} onPage={setPage} />

      <section className="mt-8" aria-labelledby="absence-requests-h">
        <div className="flex items-baseline gap-2 border-b pb-2.5">
          <h2 id="absence-requests-h" className="text-base font-semibold">
            Đơn xin nghỉ
          </h2>
          <span className="text-muted-foreground">{requests.length}</span>
        </div>
        {requests.length === 0 ? (
          <p className="py-3 text-[13px] text-muted-foreground">Không có đơn xin nghỉ trong các buổi đang hiện.</p>
        ) : (
          <ul>
            {requests.map(({ session, request }) => (
              <li key={request.id} className="border-b py-3.5">
                <p className="font-medium">
                  Buổi {session.session_number}, {formatVnDateOnly(session.date)}{" "}
                  <span className="text-[13px] font-normal text-muted-foreground">
                    · {request.requester_role === "STUDENT" ? "học viên" : "phụ huynh"} gửi {formatVnDateTime(request.created_at)}
                  </span>
                </p>
                <p className="text-[13px] leading-5 text-muted-foreground">
                  “{request.reason}” · {absenceStatusLabel(request.status)}
                  {request.review_note ? ` · ${request.review_note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </QueryState>
  );
}

// ─── Điểm số ────────────────────────────────────────────────────────────────

export function GradesTab({ studentId }: { studentId: string }) {
  const query = useStudentGradesTab(studentId);
  const classes = query.data?.classes ?? [];
  const isEmpty = classes.every((c) => c.grades.length === 0 && !c.final_grade);
  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      hasData={query.data !== undefined}
      isEmpty={isEmpty}
      emptyTitle="Chưa có điểm"
      emptyDescription="Điểm trong sổ điểm của lớp sẽ hiện ở đây."
      onRetry={() => query.refetch()}
    >
      <div className="space-y-8">
        {classes.map((book) => (
          <section key={book.class.id} aria-labelledby={`gb-${book.class.id}`}>
            <div className="flex flex-wrap items-baseline gap-2 border-b pb-2.5">
              <h2 id={`gb-${book.class.id}`} className="text-base font-semibold">
                {book.class.name}
              </h2>
              {book.final_grade && (
                <span className="text-[13px] text-muted-foreground">
                  TB có trọng số <b className="font-semibold text-foreground">{formatScoreVi(book.final_grade.weighted_average)}</b>
                  {book.final_grade.letter_grade ? ` · ${book.final_grade.letter_grade}` : ""}
                  {book.final_grade.rank ? ` · hạng ${book.final_grade.rank}` : ""}
                  {book.final_grade.finalized_at ? ` · chốt ${formatVnDate(book.final_grade.finalized_at)}` : ""}
                </span>
              )}
            </div>
            {book.grades.length === 0 ? (
              <p className="py-3 text-[13px] text-muted-foreground">Chưa có cột điểm nào.</p>
            ) : (
              <Table className="min-w-[560px]">
                <TableCaption className="sr-only">Điểm lớp {book.class.name}</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Cột điểm</TableHead>
                    <TableHead scope="col" className="text-right">
                      Điểm
                    </TableHead>
                    <TableHead scope="col" className="text-right">
                      Trọng số
                    </TableHead>
                    <TableHead scope="col">Ngày chấm</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {book.grades.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell>
                        {g.title}
                        {g.feedback && <div className="text-xs text-muted-foreground">{g.feedback}</div>}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatScoreOutOf(g.score, g.max_score)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatScoreVi(g.weight)}</TableCell>
                      <TableCell className="whitespace-nowrap">{formatVnDate(g.graded_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        ))}
      </div>
    </QueryState>
  );
}

// ─── Tiến độ học ────────────────────────────────────────────────────────────

export function ProgressTab({ studentId }: { studentId: string }) {
  const query = useStudentProgressTab(studentId);
  const courses = query.data?.courses ?? [];
  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      hasData={query.data !== undefined}
      isEmpty={courses.length === 0}
      emptyTitle="Chưa có tiến độ"
      emptyDescription="Học viên chưa ghi danh khoá học nào của các lớp này."
      onRetry={() => query.refetch()}
    >
      <div className="space-y-8">
        {courses.map((c) => (
          <section key={c.course_id} aria-labelledby={`pr-${c.course_id}`}>
            <SectionHead id={`pr-${c.course_id}`} title={c.course_title} />
            <div className="mt-4 flex flex-wrap items-end gap-y-4">
              <Stat
                value={
                  <>
                    {c.completed_lessons}{" "}
                    <small className="text-base font-medium text-muted-foreground">/ {c.total_lessons} bài học</small>
                  </>
                }
                label="đã hoàn thành"
              />
              <Stat value={formatStudyTime(c.time_spent_seconds)} label="thời gian học" />
            </div>
            <div className="mt-4 flex max-w-md items-center gap-3">
              <ProgressBar value={c.progress_percentage} size="sm" className="flex-1" />
              <span className="text-[13px] tabular-nums">{formatRate(c.progress_percentage)}</span>
            </div>
            <p className="mt-2 text-[13px] text-muted-foreground">
              {c.completed_at
                ? `Hoàn thành ${formatVnDate(c.completed_at)}`
                : c.last_accessed_at
                  ? `Học gần nhất ${formatVnDateTime(c.last_accessed_at)}`
                  : "Chưa mở bài học nào"}
            </p>
          </section>
        ))}
      </div>
    </QueryState>
  );
}

// ─── Đánh giá AI ────────────────────────────────────────────────────────────

const BAND_LABEL: Record<string, { label: string; tone?: string }> = {
  excellent: { label: "Xuất sắc" },
  good: { label: "Tốt" },
  average: { label: "Trung bình", tone: AMBER },
  needs_attention: { label: "Cần chú ý", tone: RED },
};

interface AiAnalysis {
  headline?: string;
  summary?: string;
  strengths?: string[];
  areas_to_improve?: string[];
  student_next_steps?: string[];
}

function readAnalysis(raw: unknown): AiAnalysis {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);
  return {
    headline: typeof o.headline === "string" ? o.headline : undefined,
    summary: typeof o.summary === "string" ? o.summary : undefined,
    strengths: list(o.strengths),
    areas_to_improve: list(o.areas_to_improve),
    student_next_steps: list(o.student_next_steps),
  };
}

export function AiEvaluationsTab({ studentId }: { studentId: string }) {
  const [page, setPage] = useState(1);
  const query = useStudentEvaluationsTab(studentId, { page, page_size: PAGE_SIZE });
  const items = query.data?.items ?? [];
  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      hasData={query.data !== undefined}
      isEmpty={items.length === 0}
      emptyTitle="Chưa có đánh giá AI"
      emptyDescription="Đánh giá được tạo tự động sau các buổi học live và bài video."
      onRetry={() => query.refetch()}
    >
      <ul className="max-w-3xl">
        {items.map((ev) => {
          const band = BAND_LABEL[ev.performance_band] ?? { label: ev.performance_band };
          const analysis = readAnalysis(ev.ai_analysis);
          return (
            <li key={ev.id} className="border-b py-4 first:pt-0">
              <p className="text-[13px] text-muted-foreground">
                {formatVnDateTime(ev.session_started_at)} · {ev.context_title || ev.session_title}
              </p>
              <h3 className="mt-1 font-semibold">{analysis.headline || ev.session_title}</h3>
              <p className="mt-1 text-sm">
                <span className={band.tone}>{band.label}</span>
                <span className="text-muted-foreground"> · điểm tổng {ev.overall_score}/100</span>
              </p>
              {analysis.summary && <p className="mt-2 text-sm">{analysis.summary}</p>}
              {(analysis.areas_to_improve?.length ?? 0) > 0 && (
                <>
                  <h4 className="mt-3 text-sm font-semibold">Cần cải thiện</h4>
                  <ul className="mt-1 list-disc pl-5 text-sm">
                    {analysis.areas_to_improve?.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </>
              )}
              {(analysis.strengths?.length ?? 0) > 0 && (
                <>
                  <h4 className="mt-3 text-sm font-semibold">Điểm mạnh</h4>
                  <ul className="mt-1 list-disc pl-5 text-sm">
                    {analysis.strengths?.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">Đánh giá AI chỉ để tham khảo.</p>
      <Pager page={page} total={query.data?.total ?? 0} onPage={setPage} />
    </QueryState>
  );
}
