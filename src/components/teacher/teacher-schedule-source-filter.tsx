"use client";

import { useMemo } from "react";
import { useMyRoles } from "@/hooks/queries/use-auth";
import { organizationsFromRoles } from "@/components/teacher/class-organization-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { TimetableSourceFilter } from "@/types/class-schedule";

/** Radix SelectItem không nhận value rỗng: "tất cả lớp" dùng giá trị này, đổi về undefined ở ranh giới. */
const ALL_CLASSES = "__all__";

/**
 * Ô lọc lịch lớp theo nguồn: tất cả / lớp cá nhân (dạy tự do) / từng tổ chức giảng viên đang thuộc.
 * Giảng viên không thuộc tổ chức nào thì mọi lớp đều là lớp cá nhân, nên không hiện ô lọc.
 * Chỉ lọc lịch lớp từ `/me/timetable`; buổi livestream không mang thông tin tổ chức nên luôn hiện.
 */
export function TeacherScheduleSourceFilter({
  value,
  onChange,
}: {
  value: TimetableSourceFilter | undefined;
  onChange: (source: TimetableSourceFilter | undefined) => void;
}) {
  const { data } = useMyRoles();
  const organizations = useMemo(() => organizationsFromRoles(data?.roles), [data]);

  if (organizations.length === 0) return null;

  return (
    <Select value={value ?? ALL_CLASSES} onValueChange={(v) => onChange(v === ALL_CLASSES ? undefined : (v as TimetableSourceFilter))}>
      <SelectTrigger aria-label="Lọc lịch lớp theo nguồn" className="h-8 w-auto min-w-[9rem] rounded-full px-3 py-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_CLASSES}>Tất cả lớp</SelectItem>
        <SelectItem value="personal">Lớp cá nhân</SelectItem>
        {organizations.map((org) => (
          <SelectItem key={org.id} value={org.id}>
            {org.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
