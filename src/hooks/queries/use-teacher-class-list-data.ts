"use client";

import { useMemo, useState } from "react";
import { organizationsFromRoles } from "@/components/teacher/class-organization-field";
import { useMyRoles } from "@/hooks/queries/use-auth";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { useMyCourses } from "@/hooks/queries/use-courses";
import { classSourceLabel } from "@/components/classes/class-source-badge";
import {
  buildClassOccurrences,
  lookaheadRange,
  nextOccurrence,
  occurrencesOn,
  weeklySummaries,
} from "@/lib/teacher-class-occurrences";

/**
 * Dữ liệu của trang danh sách lớp giảng viên, gom từ hook sẵn có: lớp (`/classes/me`), khoá của giảng viên (tên nhóm),
 * vai trò (tên tổ chức) và MỘT request `/me/timetable` 14 ngày cho cả trang (lịch tuần, buổi tới, khối Hôm nay).
 */
export function useTeacherClassListData() {
  const classesQuery = useMyClasses();
  const { data: courses } = useMyCourses();
  const { data: roles } = useMyRoles();
  // Mốc "bây giờ" cố định theo lần mở trang để khoảng ngày (khoá query) không đổi mỗi lần render.
  const [now] = useState(() => new Date());
  const range = useMemo(() => lookaheadRange(now), [now]);
  const { data: timetable } = useMyTimetableEntries(range);

  const derived = useMemo(() => {
    const classes = classesQuery.data ?? [];
    const courseTitles = new Map((Array.isArray(courses) ? courses : []).map((c) => [c.id, c.title]));
    const orgNames = new Map(organizationsFromRoles(roles?.roles).map((o) => [o.id, o.name]));
    const entries = timetable?.entries ?? [];
    const occurrences = buildClassOccurrences(entries, timetable?.cancelled ?? [], range);
    const weekly = weeklySummaries(entries, range.from);
    const nextByClass = new Map([...occurrences].map(([id, list]) => [id, nextOccurrence(list, now)]));

    const courseOptions = [...new Set(classes.map((c) => c.course_id).filter((id) => courseTitles.has(id)))]
      .map((id) => ({ value: id, label: courseTitles.get(id) as string }))
      .sort((a, b) => a.label.localeCompare(b.label, "vi"));
    const sourceIds = [...new Set(classes.map((c) => c.organization_id ?? "personal"))];
    const sourceOptions = sourceIds
      .map((id) => ({ value: id, label: classSourceLabel(id === "personal" ? null : id, orgNames) }))
      .sort((a, b) => (a.value === "personal" ? -1 : b.value === "personal" ? 1 : a.label.localeCompare(b.label, "vi")));

    return {
      classes,
      now,
      courseTitles,
      myCourses: (Array.isArray(courses) ? courses : []).map((c) => ({ id: c.id, title: c.title })),
      organizationName: (id: string) => classSourceLabel(id, orgNames),
      weekly,
      nextByClass,
      // `/me/timetable` có mục thiếu `class_name`: lấy tên từ danh sách lớp thay vì để dòng trống.
      today: occurrencesOn(occurrences, now).map((o) => ({
        ...o,
        className: o.className || classes.find((c) => c.id === o.classId)?.name || "Buổi học của lớp",
      })),
      courseOptions,
      sourceOptions,
    };
  }, [classesQuery.data, courses, roles, timetable, range, now]);

  return { ...classesQuery, ...derived };
}
