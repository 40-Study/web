"use client";

import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useChildClass } from "@/hooks/queries/use-parent-dashboard";
import { formatVnDate, formatVnDateTime } from "@/lib/vn-datetime";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ChildSectionError } from "./child-section-error";
import { ChildAttendanceStatus } from "./child-attendance-status";
import { CLASS_STATUS_LABEL, SESSION_STATUS_LABEL } from "./child-analytics-format";
import { formatScoreOutOf } from "@/lib/format-score-vi";

/** "19:00" của một mốc theo giờ Việt Nam (lấy phần giờ của formatVnDateTime để không dựng formatter riêng). */
function vnTime(iso: string): string {
  const s = formatVnDateTime(iso);
  return s === "—" ? s : s.slice(-5);
}

/**
 * G8: chi tiết một lớp của con (GET /parent/children/:id/classes/:classId): giảng viên, các buổi kèm điểm danh của con,
 * đầu điểm. Backend trả mảng rỗng / số 0 / null khi phụ huynh bị tắt quyền xem điểm hoặc điểm danh (không 403 cả màn),
 * nên web đọc cờ quyền để nói "chưa được cấp quyền" thay vì "chưa có".
 */
export function ChildClassDetail({
  childId,
  classId,
  canViewGrades,
  canViewAttendance,
  onBack,
}: {
  childId: string;
  classId: string;
  canViewGrades: boolean;
  canViewAttendance: boolean;
  onBack: () => void;
}) {
  const { data, isLoading, isError, refetch } = useChildClass(childId, classId);

  const back = (
    <Button
      type="button"
      variant="ghost"
      onClick={onBack}
      className="mb-3 h-auto gap-1 p-0 text-sm font-normal text-muted-foreground hover:bg-transparent hover:text-primary-600 dark:text-gray-400"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Danh sách lớp
    </Button>
  );

  if (isLoading) {
    return (
      <div>
        {back}
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div>
        {back}
        {isError ? (
          <ChildSectionError label="thông tin lớp" onRetry={() => refetch()} />
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">Không tìm thấy lớp học.</p>
        )}
      </div>
    );
  }

  const att = data.attendance;
  return (
    <div className="space-y-5">
      <div>
        {back}
        {isError && <StaleDataNotice resourceLabel="thông tin lớp" onRetry={() => refetch()} />}
        <h2 className="text-lg font-semibold text-foreground dark:text-gray-100">{data.name}</h2>
        <p className="text-sm text-muted-foreground dark:text-gray-400">
          {CLASS_STATUS_LABEL[data.status] ?? data.status}
          {data.teacher ? ` · Giảng viên: ${data.teacher.name}` : " · Chưa có giảng viên"}
        </p>
      </div>

      <section aria-labelledby="class-attendance-heading">
        <h3 id="class-attendance-heading" className="mb-2 text-sm font-semibold text-foreground dark:text-gray-200">
          Điểm danh
        </h3>
        {canViewAttendance ? (
          <p className="text-sm text-foreground/85 dark:text-gray-300">
            {att.total_sessions === 0
              ? "Chưa có buổi nào được điểm danh."
              : `Có mặt ${att.present} · Đi muộn ${att.late} · Vắng ${att.absent} · Có phép ${att.excused} (trên ${att.total_sessions} buổi đã điểm danh)`}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground dark:text-gray-400">Bạn chưa được cấp quyền xem điểm danh của con.</p>
        )}
      </section>

      <section aria-labelledby="class-sessions-heading">
        <h3 id="class-sessions-heading" className="mb-2 text-sm font-semibold text-foreground dark:text-gray-200">
          Lịch các buổi ({data.sessions.length})
        </h3>
        {data.sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground dark:text-gray-400">Lớp chưa có buổi học nào.</p>
        ) : (
          <ul className="divide-y rounded-lg border dark:divide-gray-800 dark:border-gray-800" data-testid="class-sessions">
            {data.sessions.map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-3 p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground dark:text-gray-100">{s.title}</p>
                  <p className="text-xs text-muted-foreground dark:text-gray-400">
                    {formatVnDate(s.start_time)} · {vnTime(s.start_time)}–{vnTime(s.end_time)} ·{" "}
                    {SESSION_STATUS_LABEL[s.status] ?? s.status}
                  </p>
                </div>
                <div className="shrink-0 text-right text-xs">
                  {!canViewAttendance ? null : s.attendance_status ? (
                    <ChildAttendanceStatus status={s.attendance_status} />
                  ) : (
                    <span className="text-muted-foreground dark:text-gray-400">Chưa điểm danh</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="class-grades-heading">
        <h3 id="class-grades-heading" className="mb-2 text-sm font-semibold text-foreground dark:text-gray-200">
          Điểm trong lớp
        </h3>
        {!canViewGrades ? (
          <p className="text-sm text-muted-foreground dark:text-gray-400">Bạn chưa được cấp quyền xem điểm của con.</p>
        ) : data.grades.length === 0 ? (
          <p className="text-sm text-muted-foreground dark:text-gray-400">Chưa có điểm nào trong lớp này.</p>
        ) : (
          <ul className="divide-y rounded-lg border dark:divide-gray-800 dark:border-gray-800" data-testid="class-grades">
            {data.grades.map((g, i) => (
              <li key={`${g.assignment_id ?? "g"}-${i}`} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div className="min-w-0">
                  <p className="text-foreground dark:text-gray-100">{g.title}</p>
                  <p className="text-xs text-muted-foreground dark:text-gray-400">Chấm ngày {formatVnDate(g.graded_at)}</p>
                </div>
                <span className="shrink-0 font-medium text-foreground dark:text-gray-100">
                  {formatScoreOutOf(g.score, g.max_score)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
