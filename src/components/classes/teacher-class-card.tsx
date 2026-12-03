import Link from "next/link";
import { AlertTriangle, CalendarClock, CalendarDays, ClipboardCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ClassSourceBadge } from "@/components/classes/class-source-badge";
import { ClassInfoEditButton } from "@/components/classes/class-info-edit-button";
import type { Class } from "@/services/class.service";
import { getClassDisplayBadge, isClassArchived } from "@/lib/class-status";
import { isSubstituteOnlyClass } from "@/lib/class-teacher-role";
import type { ClassOccurrence } from "@/lib/teacher-class-occurrences";
import { relativeDayLabel, timeRangeLabel } from "@/lib/teacher-class-date-label";
import { cn } from "@/lib/utils";

/** Trạng thái tải thời khoá biểu của cả trang (một request cho mọi thẻ). */
export type ScheduleLoadState = "loading" | "ready" | "error";

interface TeacherClassCardProps {
  cls: Class;
  next?: ClassOccurrence;
  /** Lịch tuần rút gọn ("T2, T4, T6 · 19:00–21:00"); vắng thì ẩn dòng. */
  weekly?: string;
  /** Lớp đang dạy/nháp chưa có buổi thì nhắc tạo lịch; lớp đã kết thúc/lưu trữ thì không. */
  showScheduleHint: boolean;
  /** Chỉ khi "ready" mới được nói lớp chưa có buổi; đang tải thì không hiện gì, lỗi thì báo không tải được lịch. */
  scheduleState: ScheduleLoadState;
  now: Date;
}

/**
 * Thẻ một lớp: thông tin để nhận ra lớp (tên, trạng thái, sĩ số, lịch tuần, nguồn, buổi tới) rồi 2 nút. Cả thẻ bấm được
 * (link tên lớp phủ cả thẻ qua `after:inset-0`); các nút nằm trên lớp phủ nên vẫn bấm riêng được.
 */
export function TeacherClassCard({ cls, next, weekly, showScheduleHint, scheduleState, now }: TeacherClassCardProps) {
  const badge = getClassDisplayBadge(cls);
  // Lớp chỉ dạy thay (backend chỉ trả khi cửa sổ dạy thay đang mở): chỉ xem, không quản lý, không điểm danh cả lớp.
  const substitute = isSubstituteOnlyClass(cls);
  const manageHref = `/teacher/classes/${cls.id}`;
  const students = cls.max_students ? `${cls.student_count ?? 0} / ${cls.max_students}` : `${cls.student_count ?? 0}`;
  const teachers = (cls.teacher_count ?? 0) > 1 ? ` · ${cls.teacher_count} giảng viên` : "";

  return (
    <li className="relative flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-primary-300 dark:hover:border-primary-500/40">
      <div className="flex items-start justify-between gap-2">
        <Link
          href={manageHref}
          className="min-w-0 font-semibold leading-snug text-foreground after:absolute after:inset-0 after:rounded-xl hover:text-primary-600 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary dark:hover:text-primary-400"
        >
          {cls.name}
        </Link>
        <div className="flex shrink-0 gap-1">
          {substitute && <Badge variant="secondary">Dạy thay</Badge>}
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>
      </div>

      <div className="space-y-1.5 text-sm text-muted-foreground">
        <p className="flex items-center gap-2">
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          {students} học viên{teachers}
        </p>
        {weekly && (
          <p className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            {weekly}
          </p>
        )}
        <div><ClassSourceBadge organizationId={cls.organization_id} /></div>
      </div>

      {next ? (
        <p className="flex items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Buổi tới: <span className="font-medium">{relativeDayLabel(next.start, now)} {timeRangeLabel(next.start, next.end)}</span>
            {next.room ? ` · ${next.room}` : ""}
          </span>
        </p>
      ) : scheduleState === "error" ? (
        <p className="text-sm text-muted-foreground">Không tải được lịch của lớp.</p>
      ) : scheduleState === "ready" && showScheduleHint && !substitute ? (
        <p className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Chưa có buổi học trong 2 tuần tới.
          <Link href={`${manageHref}?tab=schedule`} className="font-medium underline-offset-2 hover:underline">
            Tạo lịch học
          </Link>
        </p>
      ) : null}

      <div className="relative z-10 mt-auto flex flex-wrap gap-2">
        {substitute ? (
          <Link href={manageHref} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-[44px] flex-1 sm:min-h-0 sm:flex-none")}>
            Xem lớp
          </Link>
        ) : (
          <>
            <Link href={manageHref} className={cn(buttonVariants({ size: "sm" }), "min-h-[44px] flex-1 sm:min-h-0 sm:flex-none")}>
              Quản lý lớp
            </Link>
            <Link href={`${manageHref}/attendance`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-[44px] flex-1 gap-1 sm:min-h-0 sm:flex-none")}>
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> Điểm danh
            </Link>
            {/* Lớp cá nhân (không thuộc tổ chức) trong danh sách "lớp của tôi" là lớp giảng viên tự quản; lớp tổ chức sửa ở trang lớp
                (nút chỉ hiện khi backend báo can_manage). Lớp lưu trữ chỉ đọc. */}
            {!cls.organization_id && !isClassArchived(cls.status) && (
              <ClassInfoEditButton cls={cls} className="min-h-[44px] flex-1 sm:min-h-0 sm:flex-none" />
            )}
          </>
        )}
      </div>
    </li>
  );
}
