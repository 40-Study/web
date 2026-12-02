import Link from "next/link";
import type { Class } from "@/services/class.service";
import { TeacherClassCard } from "@/components/classes/teacher-class-card";
import { classStatusTab, type ClassGroup } from "@/lib/teacher-class-grouping";
import type { ClassOccurrence } from "@/lib/teacher-class-occurrences";
import type { ScheduleLoadState } from "@/components/classes/teacher-class-card";

interface TeacherClassGroupSectionProps {
  group: ClassGroup<Class>;
  /** Lớp lưới của danh sách thẻ: nhóm đứng riêng dùng lưới 1/2/3 cột, nhóm bị dồn hàng chỉ 1 cột. */
  gridClassName: string;
  now: Date;
  nextByClass: Map<string, ClassOccurrence | undefined>;
  weekly: Map<string, string>;
  scheduleState: ScheduleLoadState;
  /**
   * Nhóm nằm chung một hàng lưới với nhóm khác (khoá 1 lớp): tiêu đề luôn đúng 2 dòng cố định (tên 1 dòng, link dòng
   * dưới) để thẻ của các nhóm cùng hàng thẳng nhau, dù tên khoá dài ngắn khác nhau hay nhóm không có link khoá.
   */
  packed?: boolean;
}

/** Link "Mở khoá học": chạm được 44px ở mobile, ≥ 32px từ sm. */
const COURSE_LINK = "inline-flex min-h-[44px] items-center text-sm font-medium text-primary-600 hover:underline dark:text-primary-400 sm:min-h-8";

/** Một nhóm lớp (theo khoá / tổ chức): tiêu đề + số lớp + "Mở khoá học", rồi các thẻ lớp. */
export function TeacherClassGroupSection({ group, gridClassName, now, nextByClass, weekly, scheduleState, packed = false }: TeacherClassGroupSectionProps) {
  const courseLink = group.courseId ? (
    <Link href={`/teacher/courses/${group.courseId}`} className={COURSE_LINK}>
      Mở khoá học →
    </Link>
  ) : null;
  return (
    <section aria-label={group.title} className={packed ? "space-y-2" : "space-y-3"}>
      {packed ? (
        <div className="flex min-h-[4.75rem] flex-col justify-start sm:min-h-[3.75rem]" data-testid="class-group-header">
          <h2 className="truncate font-semibold text-foreground" title={group.title}>
            {group.title} <span className="font-normal text-muted-foreground">· {group.classes.length} lớp</span>
          </h2>
          {courseLink}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1" data-testid="class-group-header">
          <h2 className="font-semibold text-foreground">
            {group.title} <span className="font-normal text-muted-foreground">· {group.classes.length} lớp</span>
          </h2>
          {courseLink}
        </div>
      )}
      <ul className={gridClassName}>
        {group.classes.map((cls) => {
          const tab = classStatusTab(cls);
          return (
            <TeacherClassCard
              key={cls.id}
              cls={cls}
              now={now}
              next={nextByClass.get(cls.id)}
              weekly={weekly.get(cls.id)}
              showScheduleHint={tab === "teaching" || tab === "draft"}
              scheduleState={scheduleState}
            />
          );
        })}
      </ul>
    </section>
  );
}
