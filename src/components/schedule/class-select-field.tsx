"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { SelectGroup, SelectLabel } from "@/components/ui/select-group";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { useMyCourses } from "@/hooks/queries/use-courses";
import { selectableClasses } from "@/lib/class-status";
import { assignedClasses } from "@/lib/class-teacher-role";
import type { Class } from "@/services/class.service";

const UNKNOWN_COURSE = "Khoá học khác";
/** Lớp không gắn khoá (backend `course_id` null/vắng, vd. lớp tổ chức): gom một nhóm, khoá React ổn định thay vì `undefined`. */
const NO_COURSE_KEY = "__no_course__";

export interface ClassGroup {
  courseId: string;
  courseTitle: string;
  classes: Class[];
}

/** Gom lớp chọn được theo khoá, giữ thứ tự xuất hiện; khoá không có tên (không phải của giáo viên) rơi về nhãn chung. */
export function groupClassesByCourse(classes: readonly Class[], titles: ReadonlyMap<string, string>): ClassGroup[] {
  const groups = new Map<string, ClassGroup>();
  for (const cls of selectableClasses(classes)) {
    const key = cls.course_id || NO_COURSE_KEY;
    const group = groups.get(key) ?? {
      courseId: key,
      courseTitle: titles.get(key) ?? UNKNOWN_COURSE,
      classes: [],
    };
    group.classes.push(cls);
    groups.set(key, group);
  }
  return Array.from(groups.values());
}

/** Một ô "Lớp *" gom theo khoá; chỉ tải khi form mở ở chế độ tạo (`enabled`). */
export function ClassSelectField({
  value,
  onChange,
  enabled,
}: {
  value: string;
  onChange: (classId: string) => void;
  enabled: boolean;
}) {
  const { data: myClasses = [], isLoading: classesLoading } = useMyClasses({ enabled });
  const { data: myCourses = [], isLoading: coursesLoading } = useMyCourses(undefined, { enabled });
  const loading = classesLoading || coursesLoading;
  const groups = useMemo(
    // Lớp chỉ dạy thay không tạo lịch được (backend từ chối): không đưa vào ô chọn.
    () => groupClassesByCourse(assignedClasses(myClasses), new Map(myCourses.map((c) => [c.id, c.title]))),
    [myClasses, myCourses]
  );

  return (
    <div className="space-y-2">
      <Label htmlFor="event-class">Lớp *</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="event-class" disabled={loading}>
          <SelectValue placeholder={loading ? "Đang tải..." : "Chọn lớp"} />
        </SelectTrigger>
        <SelectContent>
          {groups.map((group) => (
            <SelectGroup key={group.courseId}>
              <SelectLabel>{group.courseTitle}</SelectLabel>
              {group.classes.map((cls) => (
                <SelectItem key={cls.id} value={cls.id}>
                  {cls.name}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {!loading && groups.length === 0 && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Bạn chưa có lớp nào đang mở. Mở lớp trong trang chi tiết khoá học.{" "}
          <Link href="/teacher/courses" className="font-medium underline">
            Đến danh sách khoá học
          </Link>
        </p>
      )}
    </div>
  );
}

/** Gợi ý: lịch cố định hằng tuần đặt ở tab "Lịch học" của lớp, không phải ở form buổi lẻ này. */
export function WeeklyScheduleHint({ classId }: { classId: string }) {
  const href = classId ? `/teacher/classes/${classId}?tab=schedule` : "/teacher/classes";
  return (
    <p className="text-xs text-muted-foreground">
      Lịch cố định hằng tuần của lớp đặt ở trang lớp, tab Lịch học.{" "}
      <Link href={href} className="font-medium text-primary-600 underline dark:text-primary-400">
        {classId ? "Mở tab Lịch học của lớp" : "Đến danh sách lớp"}
      </Link>
    </p>
  );
}
