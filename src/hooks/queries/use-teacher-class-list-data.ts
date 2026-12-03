"use client";

import { useMemo, useState } from "react";
import { organizationsFromRoles } from "@/components/teacher/class-organization-field";
import { useMyRoles } from "@/hooks/queries/use-auth";
import { useMyTimetableEntries } from "@/hooks/queries/use-class-schedule";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { isPendingSubstituteClass, isSubstituteOnlyClass } from "@/lib/class-teacher-role";
import { useMyCourses } from "@/hooks/queries/use-courses";
import { classSourceLabel } from "@/components/classes/class-source-badge";
import type { ScheduleLoadState } from "@/components/classes/teacher-class-card";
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
  const coursesQuery = useMyCourses();
  const courses = coursesQuery.data;
  const { data: roles } = useMyRoles();
  // Mốc "bây giờ" cố định theo lần mở trang để khoảng ngày (khoá query) không đổi mỗi lần render.
  const [now] = useState(() => new Date());
  const range = useMemo(() => lookaheadRange(now), [now]);
  const timetableQuery = useMyTimetableEntries(range);
  const timetable = timetableQuery.data;
  // Trạng thái lịch cho thẻ lớp: chỉ nói "chưa có buổi" khi lịch đã tải được; lỗi thì nói là không tải được.
  const scheduleState: ScheduleLoadState = timetableQuery.isSuccess ? "ready" : timetableQuery.isError ? "error" : "loading";

  const derived = useMemo(() => {
    const allClasses = classesQuery.data ?? [];
    // Thẻ lớp chỉ cho lớp mở được: dòng dạy thay chưa tới cửa sổ truy cập (dòng tối giản, trang lớp còn 404) không thành
    // thẻ; buổi của nó vẫn hiện ở lịch / khối Hôm nay với nhãn "Dạy thay".
    const classes = allClasses.filter((c) => !isPendingSubstituteClass(c));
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
      myCourses: (Array.isArray(courses) ? courses : []).map((c) => ({ id: c.id, title: c.title, delivery_mode: c.delivery_mode })),
      organizationName: (id: string) => classSourceLabel(id, orgNames),
      weekly,
      nextByClass,
      // `ownClass`: lớp được phân công trong /classes/me (điểm danh được). Không có, hoặc chỉ là lớp dạy thay
      // (`teacher_role: "substitute"`) = buổi dạy thay lớp người khác. Mục thiếu
      // `class_name` thì lấy tên từ danh sách lớp thay vì để dòng trống.
      today: occurrencesOn(occurrences, now).map((o) => {
        const own = allClasses.find((c) => c.id === o.classId);
        return { ...o, ownClass: !!own && !isSubstituteOnlyClass(own), className: o.className || own?.name || "Lịch học của lớp" };
      }),
      courseOptions,
      sourceOptions,
    };
  }, [classesQuery.data, courses, roles, timetable, range, now]);

  return {
    ...classesQuery,
    ...derived,
    scheduleState,
    // Đã có kết quả /courses/mine (kể cả lỗi): tới lúc đó mới nhóm lớp, để thẻ không nhảy từ "Lớp khác" sang nhóm khoá.
    coursesSettled: !coursesQuery.isPending,
    coursesLoading: coursesQuery.isPending,
  };
}
