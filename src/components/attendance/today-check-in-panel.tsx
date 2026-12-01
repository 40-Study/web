"use client";

import { useMemo } from "react";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { formatVnDateTime } from "@/lib/vn-datetime";
import type { SessionAttendance } from "@/services/session.service";
import type { TimetableEntry } from "@/types/class-schedule";
import { SessionCheckIn } from "./session-check-in";

/** Ngày hôm nay theo giờ Việt Nam (UTC+7, không có giờ mùa hè), "YYYY-MM-DD" — không phụ thuộc múi giờ máy. */
export function vnTodayYmd(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

/** `GET /me/attendances` có `early_leave_minutes` (dto.SessionAttendanceResponseDTO) mà type chung chưa khai báo. */
type AttendanceWithEarlyLeave = SessionAttendance & { early_leave_minutes?: number };

/** Buổi học cụ thể (có session_id) diễn ra hôm nay; mục lịch lặp tuần không có session_id thì không điểm danh được. */
export function todaySessions(entries: TimetableEntry[], today: string): TimetableEntry[] {
  return entries
    .filter((e) => !!e.session_id && (e.date ?? "").slice(0, 10) === today)
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
}

/**
 * G26: học viên tự check-in/check-out cho buổi học HÔM NAY (backend chỉ mở check-in trong ngày của buổi, giờ VN).
 * `attendances` là toàn bộ lịch sử của trang Chuyên cần (đã tải sẵn) — dùng để biết buổi nào đã vào/ra lớp.
 */
export function TodayCheckInPanel({ attendances }: { attendances: SessionAttendance[] | undefined }) {
  const today = vnTodayYmd();
  const range = useMemo(() => ({ from: today, to: today }), [today]);
  const { data, isLoading, isError, refetch } = useMyTimetableEntries(range);
  const sessions = useMemo(() => todaySessions(data?.entries ?? [], today), [data, today]);

  if (isLoading) return null;
  if (isError && !data) {
    return (
      <p className="mb-5 text-sm text-muted-foreground dark:text-gray-400">Không tải được lịch hôm nay để điểm danh.</p>
    );
  }
  if (sessions.length === 0) return null;

  return (
    <section
      aria-label="Điểm danh hôm nay"
      className="mb-6 rounded-lg border border-primary-200 bg-primary-50/50 p-4 dark:border-primary-800 dark:bg-primary-950/30"
    >
      <h2 className="text-sm font-semibold text-foreground dark:text-gray-100">Buổi học hôm nay</h2>
      {isError && <StaleDataNotice resourceLabel="lịch hôm nay" onRetry={() => refetch()} className="mt-2" />}
      <ul className="mt-3 space-y-3">
        {sessions.map((s) => {
          const att = attendances?.find((a) => a.session_id === s.session_id) as AttendanceWithEarlyLeave | undefined;
          return (
            <li key={s.session_id} className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground dark:text-gray-100">
                  {s.class_name}
                  {s.topic ? ` · ${s.topic}` : ""}
                </p>
                <p className="text-xs text-muted-foreground dark:text-gray-400">
                  {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                  {att?.check_in_time && ` · Vào lớp ${formatVnDateTime(att.check_in_time)}`}
                  {att?.check_out_time && ` · Ra lớp ${formatVnDateTime(att.check_out_time)}`}
                  {!!att?.late_minutes && ` · Muộn ${att.late_minutes} phút`}
                  {!!att?.early_leave_minutes && ` · Về sớm ${att.early_leave_minutes} phút`}
                </p>
              </div>
              <SessionCheckIn
                sessionId={s.session_id as string}
                checkedInAt={att?.check_in_time}
                checkedOutAt={att?.check_out_time}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
