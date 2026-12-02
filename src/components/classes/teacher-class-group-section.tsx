import Link from "next/link";
import type { Class } from "@/services/class.service";
import { TeacherClassCard } from "@/components/classes/teacher-class-card";
import { classStatusTab, type ClassGroup } from "@/lib/teacher-class-grouping";
import type { ClassOccurrence } from "@/lib/teacher-class-occurrences";

interface TeacherClassGroupSectionProps {
  group: ClassGroup<Class>;
  /** Lớp lưới của danh sách thẻ: nhóm đứng riêng dùng lưới 1/2/3 cột, nhóm bị dồn hàng chỉ 1 cột. */
  gridClassName: string;
  now: Date;
  nextByClass: Map<string, ClassOccurrence | undefined>;
  weekly: Map<string, string>;
}

/** Một nhóm lớp (theo khoá / tổ chức): tiêu đề + số lớp + "Mở khoá học", rồi các thẻ lớp. */
export function TeacherClassGroupSection({ group, gridClassName, now, nextByClass, weekly }: TeacherClassGroupSectionProps) {
  return (
    <section aria-label={group.title} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-semibold text-foreground">
          {group.title} <span className="font-normal text-muted-foreground">· {group.classes.length} lớp</span>
        </h2>
        {group.courseId && (
          <Link href={`/teacher/courses/${group.courseId}`} className="text-sm font-medium text-primary-600 hover:underline dark:text-primary-400">
            Mở khoá học →
          </Link>
        )}
      </div>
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
            />
          );
        })}
      </ul>
    </section>
  );
}
