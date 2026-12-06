"use client";

import Link from "next/link";
import { BookOpen, CalendarClock, User } from "lucide-react";
import { LiveRoomEntryAction } from "@/components/livestream/live-room-entry-action";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { courseLearnHref } from "@/lib/course-learn-href";
import { roomHref } from "@/lib/class-session-room";
import { relativeDayLabel, timeRangeLabel } from "@/lib/teacher-class-date-label";
import { cn } from "@/lib/utils";
import { sessionRoomEntry, sessionStartLabel, sessionTitleInClass, type ClassSessionItem, type StudentClassRef } from "./class-student-model";

const BUTTON = "min-h-[44px] gap-1 sm:min-h-0";

/**
 * "Vào phòng" của một buổi lớp: nút khi vào được (live, hoặc từ 15 phút trước giờ tới 15 phút sau giờ kết thúc, có phòng),
 * còn lại dòng "Phòng mở lúc HH:mm". Cùng quy tắc với trang chủ và lịch (`classRoomEntry`); `vnNow` là giờ tường VN.
 */
export function ClassSessionJoinAction({ session, vnNow, size = "sm" }: { session: ClassSessionItem; vnNow: Date; size?: "sm" | "default" }) {
  return (
    <LiveRoomEntryAction
      entry={sessionRoomEntry(session, vnNow)}
      href={session.room ? roomHref(session.room) : ""}
      now={vnNow}
      buttonClassName={cn(buttonVariants({ size }), BUTTON)}
    />
  );
}

interface Props {
  item: StudentClassRef;
  /** Buổi tới gần nhất của lớp; vắng khi không có (hoặc chưa tải xong). */
  session?: ClassSessionItem;
  loading: boolean;
  /** Đã tải được thời khoá biểu: phân biệt "không có buổi" với "không tải được". */
  loaded: boolean;
  vnNow: Date;
}

/** Thẻ nổi bật "Buổi tới" của lớp: giờ, giảng viên, "Vào phòng" khi tới cửa sổ vào phòng (không thì đếm ngược), "Học bài" tới khoá. */
export function ClassStudentNextSessionCard({ item, session, loading, loaded, vnNow }: Props) {
  const teacher = item.course?.instructor?.name?.trim();
  const learnHref = item.course ? courseLearnHref(item.course.slug) : undefined;

  return (
    <section aria-labelledby="class-next-session" className="rounded-2xl border border-primary-200 bg-primary-50/60 p-4 dark:border-primary-500/30 dark:bg-primary-500/10">
      <h2 id="class-next-session" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary-700 dark:text-primary-300">
        <CalendarClock className="h-4 w-4" aria-hidden="true" /> Buổi tới
      </h2>
      {loading ? (
        <Skeleton className="mt-2 h-12 w-64" aria-label="Đang tải" />
      ) : session ? (
        <div className="mt-2 space-y-1">
          <p className="break-words text-base font-semibold text-foreground">{sessionTitleInClass(session.title, item.className)}</p>
          <p className="text-sm font-medium text-foreground">{`${relativeDayLabel(session.start, vnNow)}, ${timeRangeLabel(session.start, session.end)}`}</p>
          {session.detail && <p className="text-xs text-muted-foreground">{session.detail}</p>}
          <p className="text-sm text-muted-foreground">{sessionStartLabel(session.start, session.end, vnNow)}</p>
        </div>
      ) : (
        <p className="mt-2 text-sm font-medium text-foreground">
          {loaded ? (item.isEnded ? "Lớp đã kết thúc" : "Chưa có buổi trong 7 ngày tới") : "—"}
        </p>
      )}
      {teacher && (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
          <User className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="font-medium text-foreground">{teacher}</span>
        </p>
      )}
      {(session || learnHref) && !loading && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {session && <ClassSessionJoinAction session={session} vnNow={vnNow} size="default" />}
          {learnHref && (
            <Link href={learnHref} className={cn(buttonVariants({ variant: "outline" }), BUTTON)}>
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Học bài
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
