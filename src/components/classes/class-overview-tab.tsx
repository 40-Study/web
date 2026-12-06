"use client";

import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { sessionDisplayMeta } from "@/components/classes/class-session-list";
import { hasVnSessionEnded, vnSessionInstant } from "@/lib/vn-datetime";
import type { ClassSession } from "@/services/session.service";

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const vnDay = (now: Date) => now.toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

/** "2026-12-04" -> "T6 04/12" (thứ tính từ ngày thuần, không qua múi giờ trình duyệt). */
export function sessionDayLabel(date: string): string {
  const [y, m, d] = date.slice(0, 10).split("-");
  const weekday = WEEKDAYS[new Date(`${y}-${m}-${d}T12:00:00Z`).getUTCDay()];
  return `${weekday} ${d}/${m}`;
}

export const hhmm = (t: string) => t.slice(0, 5);

/** Gom số liệu của lớp từ danh sách buổi đã có: buổi tới, buổi hôm nay, đã dạy, buổi đã qua chưa điểm danh. */
export function summarizeSessions(sessions: readonly ClassSession[], now: Date = new Date()) {
  const held = sessions.filter((s) => s.status !== "cancelled");
  const isOver = (s: ClassSession) => s.status === "completed" || hasVnSessionEnded(s.date, s.end_time, now, s.start_time);
  const upcoming = held
    .filter((s) => !isOver(s))
    .sort((a, b) => (vnSessionInstant(a.date, a.start_time) ?? 0) - (vnSessionInstant(b.date, b.start_time) ?? 0));
  const today = vnDay(now);
  return {
    total: sessions.length,
    held: held.length,
    taught: held.length - upcoming.length,
    upcoming,
    todaySession: upcoming.find((s) => s.date.slice(0, 10) === today),
    // Chỉ đếm khi backend trả `attendance_complete` (backend cũ không trả thì không biết buổi nào chưa điểm danh).
    unmarked: held.filter((s) => isOver(s) && (s.student_count ?? 0) > 0 && s.attendance_complete === false).length,
    today,
  };
}
export type SessionSummary = ReturnType<typeof summarizeSessions>;

/** Dải số liệu dưới tiêu đề lớp: chỉ hiện thẻ nào có dữ liệu. */
export function ClassStatStrip({
  studentCount,
  maxStudents,
  summary,
  assignmentCount,
}: {
  studentCount: number;
  maxStudents?: number;
  summary?: SessionSummary;
  assignmentCount?: number;
}) {
  const next = summary?.upcoming[0];
  const stats: { label: string; value: string }[] = [
    { label: "Học viên", value: maxStudents ? `${studentCount} / ${maxStudents}` : String(studentCount) },
  ];
  if (next && summary) {
    const day = next.date.slice(0, 10) === summary.today ? "Hôm nay" : sessionDayLabel(next.date);
    stats.push({ label: "Buổi tới", value: `${day} ${hhmm(next.start_time)}` });
  }
  if (summary && summary.held > 0) stats.push({ label: "Đã dạy", value: `${summary.taught} / ${summary.held} buổi` });
  if (assignmentCount !== undefined) stats.push({ label: "Bài tập", value: String(assignmentCount) });
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="min-w-0 rounded-xl border border-border bg-card px-4 py-3">
          <dt className="text-xs text-muted-foreground">{s.label}</dt>
          <dd className="mt-0.5 truncate text-lg font-semibold">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tab "Tổng quan": 3 buổi sắp tới và danh sách "Cần làm", chỉ dùng dữ liệu trang lớp đã tải. */
export function ClassOverviewTab({
  query,
  summary,
  canWrite,
  attendanceHref,
  absenceRequestsHref,
  pendingAbsences,
  absencesLoading = false,
  readOnly = false,
  onOpenTab,
}: {
  query: { isLoading: boolean; isError: boolean; error: unknown; data?: unknown; refetch: () => unknown };
  summary: SessionSummary;
  canWrite: boolean;
  attendanceHref?: string;
  absenceRequestsHref?: string;
  pendingAbsences: number;
  /** Đơn xin vắng còn đang tải: chưa kết luận "không có việc nào" trong khối "Cần làm". */
  absencesLoading?: boolean;
  /** Lớp lưu trữ chỉ đọc: link điểm danh thành "Xem điểm danh". */
  readOnly?: boolean;
  onOpenTab: (tab: "schedule") => void;
}) {
  const todos: { key: string; count: number; label: string; href?: string; cta: string }[] = [];
  if (pendingAbsences > 0 && absenceRequestsHref)
    todos.push({ key: "absence", count: pendingAbsences, label: "Đơn xin vắng chờ duyệt", href: absenceRequestsHref, cta: "Xem" });
  if (summary.unmarked > 0)
    todos.push({ key: "unmarked", count: summary.unmarked, label: "Buổi đã qua chưa điểm danh đủ", href: attendanceHref, cta: readOnly ? "Xem điểm danh" : "Điểm danh" });

  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="text-base">Buổi học sắp tới</CardTitle>
          {summary.total > 0 && (
            <Button variant="ghost" size="sm" onClick={() => onOpenTab("schedule")}>
              Xem tất cả buổi
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <QueryState
            hasData={query.data !== undefined}
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            onRetry={() => query.refetch()}
            loadingFallback={<div className="h-24 animate-pulse rounded-md bg-muted" />}
          >
            {summary.total === 0 ? (
              <EmptyState
                icon={CalendarPlus}
                title="Lớp chưa có lịch học"
                description={canWrite ? "Thêm lịch học hằng tuần rồi tạo buổi từ lịch để lớp có buổi học." : "Giảng viên của lớp chưa thêm lịch học."}
                action={canWrite ? <Button onClick={() => onOpenTab("schedule")}>Tạo lịch học</Button> : undefined}
                className="py-6"
              />
            ) : summary.upcoming.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Lớp không còn buổi nào sắp tới.</p>
            ) : (
              <ul className="divide-y divide-border">
                {summary.upcoming.slice(0, 3).map((s) => {
                  const isToday = s.date.slice(0, 10) === summary.today;
                  const meta = sessionDisplayMeta(s);
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                      <div className="w-24 shrink-0">
                        <p className="text-sm font-semibold">{isToday ? "Hôm nay" : sessionDayLabel(s.date)}</p>
                        <p className="text-xs text-muted-foreground">{hhmm(s.start_time)}–{hhmm(s.end_time)}</p>
                      </div>
                      <p className="min-w-0 flex-1 truncate text-sm">{s.topic || "Buổi học"}</p>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {isToday && attendanceHref && (
                        <Button asChild size="sm"><Link href={attendanceHref}>Điểm danh</Link></Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </QueryState>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Cần làm</CardTitle></CardHeader>
        <CardContent>
          {query.isLoading || absencesLoading ? (
            <div role="status" aria-busy="true" className="space-y-3">
              <span className="sr-only">Đang tải việc cần làm…</span>
              <Skeleton variant="text" className="w-3/4" />
              <Skeleton variant="text" className="w-1/2" />
            </div>
          ) : todos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có việc nào đang chờ.</p>
          ) : (
            <ul className="space-y-3">
              {todos.map((t) => (
                <li key={t.key} className="flex items-center gap-3 text-sm">
                  <Badge variant="warning" className="h-6 min-w-6 font-semibold">{t.count}</Badge>
                  <span className="flex-1">{t.label}</span>
                  {t.href && <Link href={t.href} className="font-medium text-primary-600 hover:underline">{t.cta}</Link>}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
