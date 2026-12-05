import Link from "next/link";
import { CalendarClock, ChevronRight, ClipboardList, GraduationCap, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { relativeDayLabel, timeRangeLabel } from "@/lib/teacher-class-date-label";
import { classCourseTitle, type ClassSessionItem, type StudentClassRef } from "./class-student-model";

interface ClassStudentCardProps {
  item: StudentClassRef;
  /** Buổi gần nhất trong 7 ngày tới (`undefined` khi chưa có hoặc thời khoá biểu chưa tải được). */
  nextSession?: ClassSessionItem;
  /** Số bài đang mở chưa nộp; `undefined` khi danh sách bài tập chưa tải được (không hiện số 0 giả). */
  openAssignments?: number;
  /** Thời khoá biểu đã tải xong: lúc đó mới được nói "chưa có buổi trong 7 ngày tới". */
  scheduleKnown: boolean;
  vnNow: Date;
}

/** Thẻ một lớp trong "Lớp của tôi": tên lớp, khoá, giảng viên, buổi sắp tới, số bài cần làm. Cả thẻ là liên kết. */
export function ClassStudentCard({ item, nextSession, openAssignments, scheduleKnown, vnNow }: ClassStudentCardProps) {
  const teacher = item.course?.instructor?.name?.trim();
  const courseTitle = classCourseTitle(item);
  return (
    <Link
      href={`/my-classes/${encodeURIComponent(item.classId)}`}
      className="group flex h-full flex-col gap-3 rounded-2xl border bg-card p-4 shadow-card transition-colors hover:border-primary-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:hover:border-primary-700"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="line-clamp-2 break-words font-semibold text-foreground">{item.className}</h2>
          {courseTitle && (
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
              <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{courseTitle}</span>
            </p>
          )}
        </div>
        {item.partnerLocked ? (
          <Badge variant="warning" className="shrink-0 whitespace-nowrap">Tạm khoá</Badge>
        ) : item.isEnded ? (
          <Badge variant="secondary">Đã kết thúc</Badge>
        ) : null}
      </div>

      <dl className="space-y-1.5 text-sm">
        {teacher && (
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />
            <dt className="sr-only">Giảng viên</dt>
            <dd className="truncate">{teacher}</dd>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <dt className="sr-only">Buổi tới</dt>
          <dd className={nextSession ? "font-medium text-foreground" : "text-muted-foreground"}>
            {nextSession
              ? `${relativeDayLabel(nextSession.start, vnNow)}, ${timeRangeLabel(nextSession.start, nextSession.end)}`
              : scheduleKnown
                ? "Chưa có buổi trong 7 ngày tới"
                : "Chưa rõ buổi tới"}
          </dd>
        </div>
        {openAssignments !== undefined && (
          <div className="flex items-center gap-1.5">
            <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <dt className="sr-only">Bài tập</dt>
            <dd className={openAssignments > 0 ? "font-medium text-foreground" : "text-muted-foreground"}>
              {openAssignments > 0 ? `${openAssignments} bài cần làm` : "Không có bài cần làm"}
            </dd>
          </div>
        )}
      </dl>

      <span className="mt-auto inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-primary-600 group-hover:underline sm:min-h-0 dark:text-primary-400">
        Xem lớp <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </Link>
  );
}
