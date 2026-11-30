"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TeacherContactsResponse } from "@/services/teacher-contacts.service";
import { ALL_FILTER, classOptionsForCourse } from "./teacher-contact-groups";

/** Hai ô lọc Khoá / Lớp; chọn khoá thì danh sách lớp chỉ còn lớp của khoá đó. */
export function TeacherContactFilters({
  filters,
  courseId,
  classId,
  onCourseChange,
  onClassChange,
}: {
  filters: TeacherContactsResponse["filters"];
  courseId: string;
  classId: string;
  onCourseChange: (id: string) => void;
  onClassChange: (id: string) => void;
}) {
  const classes = classOptionsForCourse(filters.classes, courseId);
  if (filters.courses.length === 0 && filters.classes.length === 0) return null;
  return (
    <div className="flex gap-2 px-1">
      <div className="min-w-0 flex-1">
        <Select value={courseId} onValueChange={onCourseChange}>
          <SelectTrigger aria-label="Lọc theo khoá" className="h-8 w-full text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>Khoá: Tất cả</SelectItem>
            {filters.courses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-0 flex-1">
        <Select value={classId} onValueChange={onClassChange}>
          <SelectTrigger aria-label="Lọc theo lớp" className="h-8 w-full text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_FILTER}>Lớp: Tất cả</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
