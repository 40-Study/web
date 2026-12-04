"use client";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { OrgBranch, OrgTeacher } from "@/services/org-facility.service";

/** Radix SelectItem không nhận value rỗng: "tất cả" dùng giá trị này, đổi về "" ở ranh giới state. */
const ALL = "__all__";

export interface OrgScheduleFilterValue {
  teacher_id: string;
  branch_id: string;
  room_id: string;
}

export const EMPTY_ORG_SCHEDULE_FILTER: OrgScheduleFilterValue = { teacher_id: "", branch_id: "", room_id: "" };

interface OrgScheduleFiltersProps {
  value: OrgScheduleFilterValue;
  onChange: (value: OrgScheduleFilterValue) => void;
  teachers: OrgTeacher[];
  branches: OrgBranch[];
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <Label className="flex items-center gap-2 text-sm text-foreground/85">
      {label}
      <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? "" : v)}>
        <SelectTrigger aria-label={label} className="h-8 w-auto min-w-[9rem] px-2 py-1 text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </Label>
  );
}

/** Bộ lọc lịch tổng: giảng viên, chi nhánh, phòng (phòng chỉ liệt kê của chi nhánh đang chọn). Đổi chi nhánh thì bỏ phòng đã chọn. */
export function OrgScheduleFilters({ value, onChange, teachers, branches }: OrgScheduleFiltersProps) {
  const rooms = branches.filter((b) => !value.branch_id || b.id === value.branch_id).flatMap((b) => b.rooms.map((r) => ({ ...r, branchName: b.name })));
  return (
    <div className="flex flex-wrap gap-3">
      <FilterSelect label="Giảng viên" value={value.teacher_id} onChange={(teacher_id) => onChange({ ...value, teacher_id })}>
        <SelectItem value={ALL}>Tất cả giảng viên</SelectItem>
        {teachers.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            {t.full_name?.trim() || t.user_name}
          </SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect label="Chi nhánh" value={value.branch_id} onChange={(branch_id) => onChange({ ...value, branch_id, room_id: "" })}>
        <SelectItem value={ALL}>Tất cả chi nhánh</SelectItem>
        {branches.map((b) => (
          <SelectItem key={b.id} value={b.id}>
            {b.name}
          </SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect label="Phòng" value={value.room_id} onChange={(room_id) => onChange({ ...value, room_id })}>
        <SelectItem value={ALL}>Tất cả phòng</SelectItem>
        {rooms.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {value.branch_id ? r.name : `${r.name} · ${r.branchName}`}
          </SelectItem>
        ))}
      </FilterSelect>
    </div>
  );
}
