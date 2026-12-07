"use client";

import { OptionSelect } from "@/components/common/option-select";
import { Label } from "@/components/ui/label";
import type { TeacherClassRole } from "@/services/class.service";

/** Vai mặc định khi gán thêm giảng viên: lớp đã có giảng viên chính (hoặc là lớp cá nhân) thì chỉ thêm được trợ giảng. */
export function defaultAssignRole(hasPrimary: boolean, orgClass: boolean): TeacherClassRole {
  return hasPrimary || !orgClass ? "assistant" : "primary";
}

/**
 * Ô chọn vai của giảng viên sắp gán (giảng viên chính / trợ giảng). Mỗi lớp chỉ có một giảng viên chính: khi đã có người, hoặc là
 * lớp cá nhân, mục "Giảng viên chính" bị khoá kèm lý do; muốn đổi người chính thì dùng nút "Đặt làm giảng viên chính" ở danh sách.
 */
export function ClassAssignTeacherRoleField({
  value,
  onChange,
  hasPrimary,
  orgClass,
}: {
  value: TeacherClassRole;
  onChange: (role: TeacherClassRole) => void;
  hasPrimary: boolean;
  orgClass: boolean;
}) {
  const primaryBlocked = hasPrimary || !orgClass;
  const hint = !orgClass
    ? "Lớp cá nhân giữ người tạo lớp làm giảng viên chính, chỉ thêm được trợ giảng."
    : hasPrimary
      ? "Lớp đã có giảng viên chính. Để đổi người chính, đặt một trợ giảng làm giảng viên chính ở danh sách."
      : "Lớp chưa có giảng viên chính.";
  return (
    <div className="space-y-1.5">
      <Label htmlFor="class-assign-teacher-role">Vai trong lớp</Label>
      <OptionSelect
        id="class-assign-teacher-role"
        value={value}
        onValueChange={(v) => onChange(v as TeacherClassRole)}
        options={[
          { value: "primary", label: "Giảng viên chính", disabled: primaryBlocked },
          { value: "assistant", label: "Trợ giảng" },
        ]}
        aria-describedby="class-assign-teacher-role-hint"
      />
      <p id="class-assign-teacher-role-hint" className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
