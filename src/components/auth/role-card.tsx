"use client";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BookOpen, Building2, Calculator, ShieldCheck } from "lucide-react";
import { SmallCheckIcon, GraduationCapIcon, UsersIcon, SettingsIcon } from "@/components/icons";

export type RoleType =
  | "student"
  | "parent"
  | "teacher"
  | "applicant"
  | "admin"
  | "owner"
  | "orgAdmin"
  | "orgAcademic"
  | "orgAccountant";

/** GD0: vai quản lý mặc định của tổ chức có thẻ riêng (trước đây ORG_ADMIN rơi vào thẻ "Quản trị hệ thống", hai vai kia thành "Học sinh"). */
const ORG_STAFF_ROLE_TYPES: Record<string, RoleType> = {
  ORG_ADMIN: "orgAdmin",
  ORG_ACADEMIC: "orgAcademic",
  ORG_ACCOUNTANT: "orgAccountant",
};

/**
 * Map role_name backend → loại thẻ hiển thị. Kiểm "applicant" TRƯỚC "teacher":
 * "TEACHER_APPLICANT" cũng chứa chữ "teacher" và từng hiện sai là thẻ "Giáo viên — Quản lý
 * lớp học" dù ứng viên chưa có quyền giảng dạy (Phase 3: /auth/system-roles trả
 * TEACHER_APPLICANT thay cho TEACHER).
 */
export function roleNameToRoleType(roleName: string): RoleType {
  const orgStaff = ORG_STAFF_ROLE_TYPES[roleName.trim().toUpperCase()];
  if (orgStaff) return orgStaff;
  const name = roleName.toLowerCase();
  if (name.includes("applicant")) return "applicant";
  if (name.includes("student")) return "student";
  if (name.includes("teacher")) return "teacher";
  if (name.includes("parent")) return "parent";
  // QA-C-10: chủ tổ chức có thẻ riêng; trước dùng chung thẻ "admin" nên hai vai trùng icon bánh răng.
  if (name.includes("owner")) return "owner";
  if (name.includes("admin")) return "admin";
  return "student";
}

interface RoleCardProps {
  role: RoleType;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  /** Override label (e.g., for org roles: "Kế toán - Trường PTIT") */
  label?: string;
  /** Override description/subtitle */
  subtitle?: string;
}

const roleConfig: Record<RoleType, { label: string; description: string; icon: React.ReactNode }> = {
  student: {
    label: "Học sinh",
    description: "Tham gia lớp học và hoàn thành bài tập",
    icon: <GraduationCapIcon size={28} />,
  },
  parent: {
    label: "Phụ huynh",
    description: "Theo dõi quá trình học tập của con",
    icon: <UsersIcon size={28} />,
  },
  teacher: {
    label: "Giáo viên",
    description: "Quản lý lớp học và bài giảng",
    icon: <UsersIcon size={28} />,
  },
  applicant: {
    label: "Đăng ký làm giảng viên",
    description: "Nộp hồ sơ để quản trị viên duyệt trở thành giảng viên",
    icon: <UsersIcon size={28} />,
  },
  admin: {
    label: "Quản trị hệ thống",
    description: "Quản lý toàn bộ hệ thống",
    icon: <SettingsIcon size={28} />,
  },
  owner: {
    label: "Chủ tổ chức",
    description: "Quản lý thành viên và lớp học của tổ chức",
    icon: <Building2 size={28} aria-hidden="true" />,
  },
  orgAdmin: {
    label: "Quản trị tổ chức",
    description: "Quản lý thành viên, vai trò và hoạt động của tổ chức",
    icon: <ShieldCheck size={28} aria-hidden="true" />,
  },
  orgAcademic: {
    label: "Giáo vụ",
    description: "Quản lý khoá học, lớp, lịch và học viên của tổ chức",
    icon: <BookOpen size={28} aria-hidden="true" />,
  },
  orgAccountant: {
    label: "Kế toán",
    description: "Theo dõi tài chính, phí sàn và hợp đồng của tổ chức",
    icon: <Calculator size={28} aria-hidden="true" />,
  },
};

export function RoleCard({ role, selected, onClick, className, label, subtitle }: RoleCardProps) {
  const config = roleConfig[role];
  const displayLabel = label || config.label;
  const displayDesc = subtitle || config.description;

  return (
    // ui-primitives-ignore: thẻ chọn một dạng radio có nội dung phong phú; RadioGroupItem của shadcn cố định phần con (chấm tròn), không chứa được avatar/tiêu đề
    <Button
      type="button"
      variant="ghost"
      role="radio"
      aria-checked={!!selected}
      aria-label={`${displayLabel} - ${displayDesc}`}
      onClick={onClick}
      // QA-C-10: thẻ CHƯA chọn từng đổi sang viền đậm + nền xám khi rê chuột/focus, trông y như đang chọn. Nay
      // trạng thái chưa chọn chỉ nhích nhẹ màu viền; "đang chọn" có viền + nền màu chủ đạo + dấu tích.
      className={cn(
        "h-auto w-full justify-start gap-4 whitespace-normal rounded-xl border-2 px-5 py-4 text-left font-normal focus-visible:ring-primary/40 focus-visible:ring-offset-0",
        selected
          ? "border-primary bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary"
          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:bg-card hover:text-muted-foreground",
        className
      )}
    >
      <div
        className={cn(
          "flex h-12 w-12 shrink-0 items-center justify-center rounded-lg",
          selected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
        )}
      >
        {config.icon}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{displayLabel}</p>
        {displayDesc && (
          <p className={cn("text-xs", selected ? "text-primary" : "text-muted-foreground")}>
            {displayDesc}
          </p>
        )}
      </div>
      <div className="ml-auto shrink-0">
        <div
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-full border-2",
            selected ? "border-primary bg-primary text-primary-foreground" : "border-border"
          )}
        >
          {selected && <SmallCheckIcon />}
        </div>
      </div>
    </Button>
  );
}
