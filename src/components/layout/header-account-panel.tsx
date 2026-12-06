"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, ChevronDown, FileText, GraduationCap, Heart, LogOut, Presentation, Receipt, Settings, ShieldCheck, Sparkles, Ticket, UserCircle, Users, Building2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeaderQuickLinks } from "@/components/layout/header-quick-links";
import { useAuthStore } from "@/stores/auth.store";
import { useLogout, useMyRoles, useSwitchRole } from "@/hooks/queries/use-auth";
import { useUnreadCount } from "@/hooks/queries/use-notifications";
import { isSelectableRole } from "@/lib/role-resolution";
import { normalizeRole } from "@/lib/routes";

export interface MenuItem {
  label: string;
  href: string;
  icon: typeof FileText;
}

// Role display config — icon lucide (không emoji), một tông màu chung; phân biệt vai trò bằng icon + nhãn
const ROLE_BADGE_CLASS = "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300";
const ROLE_CONFIG: Record<string, { label: string; icon: LucideIcon }> = {
  STUDENT: { label: "Học sinh", icon: GraduationCap },
  // Q4-T21: cả ứng dụng gọi là "Giảng viên"; huy hiệu menu tài khoản từng ghi "Giáo viên".
  TEACHER: { label: "Giảng viên", icon: Presentation },
  PARENT: { label: "Phụ huynh", icon: Users },
  // Cùng nhãn với trang đăng nhập, khu tổ chức và role-labels.ts ("Chủ tổ chức"), không phải "Quản lý".
  ORG_OWNER: { label: "Chủ tổ chức", icon: Building2 },
  ORG_ADMIN: { label: "Quản trị tổ chức", icon: Building2 },
  ORG_ACADEMIC: { label: "Giáo vụ", icon: Building2 },
  ORG_ACCOUNTANT: { label: "Kế toán", icon: Building2 },
  SYSTEM_ADMIN: { label: "Admin", icon: ShieldCheck },
  TEACHER_APPLICANT: { label: "Ứng viên GV", icon: FileText },
};

function getRoleDisplay(roleName: string) {
  return ROLE_CONFIG[roleName] || { label: roleName, icon: UserCircle };
}

// Student-only menu items (shown before common items). Menu avatar chỉ giữ mục tài khoản/mua sắm: "Bài tập" đã có chỗ
// chính ở sidebar và tab dưới (kèm số bài cần làm), không lặp ở đây.
const studentMenuItems: MenuItem[] = [
  { label: "Voucher của tôi", href: "/my-vouchers", icon: Ticket },
  { label: "Khoá học yêu thích", href: "/wishlist", icon: Heart },
];

// "Đơn hàng của tôi" (lane B vòng 2 đã có trang /orders): chỉ vai học viên/phụ huynh thấy —
// giảng viên không mua khoá, còn admin bị (app)/layout chuyển về /admin nên link sẽ chết.
export const ordersMenuItem: MenuItem = { label: "Đơn hàng của tôi", href: "/orders", icon: Receipt };

// Common menu items for all roles
const commonMenuItems: MenuItem[] = [
  { label: "Cài đặt tài khoản", href: "/settings", icon: Settings },
];


/** Mục menu tài khoản theo vai đang dùng (Header và thanh trên của AI Studio dùng chung). */
export function useHeaderUserMenuItems(): MenuItem[] {
  const { user, activeRole } = useAuthStore();
  const normalizedRole = normalizeRole(activeRole);
  const isStudent = normalizedRole === "STUDENT";
  const canSeeOrders = isStudent || normalizedRole === "PARENT";
  return [
    // Q5-T13: hồ sơ giảng viên có trang riêng nhưng trước đây chỉ vào được bằng cách gõ URL.
    ...(normalizedRole === "TEACHER" && user?.id ? [{ label: "Hồ sơ giảng viên", href: `/profile/${user.id}`, icon: UserCircle }] : []),
    ...(normalizedRole === "TEACHER" ? [{ label: "AI Studio", href: "/teacher/ai", icon: Sparkles }] : []),
    // Quản trị viên dùng AI Studio trong khu quản trị (khu /teacher chỉ dành cho giảng viên).
    ...(normalizedRole === "SYSTEM_ADMIN" ? [{ label: "AI Studio", href: "/admin/ai", icon: Sparkles }] : []),
    ...(isStudent ? studentMenuItems : []),
    ...(canSeeOrders ? [ordersMenuItem] : []),
    ...commonMenuItems,
  ];
}

/**
 * Nội dung khung tài khoản: tên, email, chuyển vai trò (từ hai vai), lối vào nhanh ở màn hình hẹp, các mục theo vai và
 * Đăng xuất. Tự lấy dữ liệu; `onClose` gọi khi người dùng chọn một mục để khung chứa đóng lại.
 */
export function HeaderAccountPanel({ onClose }: { onClose: () => void }) {
  const { user, activeRole, activeUnifiedRole, roles } = useAuthStore();
  const normalizedRole = normalizeRole(activeRole);
  const isStudent = normalizedRole === "STUDENT";
  const logoutMutation = useLogout();
  const switchRoleMutation = useSwitchRole();
  const { data: myRolesData } = useMyRoles();
  const { data: unreadData } = useUnreadCount();
  const unreadCount = unreadData?.unread_count ?? 0;
  const [showRoleSwitcher, setShowRoleSwitcher] = useState(false);
  // Q3-05: vai tuỳ biến của tổ chức không phải giao diện riêng -> không đưa vào danh sách chuyển vai trò.
  const availableRoles = (myRolesData?.roles ?? roles ?? []).filter(isSelectableRole);
  // Q6-PG-16: một vai thì không có gì để chuyển; hàng "Chuyển vai trò" chỉ hiện khi có từ hai vai trở lên.
  const canSwitchRole = availableRoles.length > 1;
  const userMenuItems = useHeaderUserMenuItems();

  return (
    <>
    <div className="px-4 py-3 border-b">
      <p className="font-semibold text-foreground">{user?.name || "Tài khoản"}</p>
      <p className="text-sm text-muted-foreground">{user?.email || ""}</p>
    </div>

    {/* Role Switcher */}
    {canSwitchRole && (
      <div className="border-b">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setShowRoleSwitcher((v) => !v)}
          aria-expanded={showRoleSwitcher}
          className="h-auto w-full justify-between rounded-none px-4 py-2.5 font-normal active:scale-100"
        >
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">Chuyển vai trò</span>
          </div>
          <div className="flex items-center gap-2">
            {activeUnifiedRole && normalizedRole && (
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${ROLE_BADGE_CLASS}`}>
                {getRoleDisplay(normalizedRole).label}
              </span>
            )}
            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showRoleSwitcher ? "rotate-180" : ""}`} />
          </div>
        </Button>
        {showRoleSwitcher && (
          <div className="px-2 pb-2 space-y-1">
            <p className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              Vai trò của bạn
            </p>
            {availableRoles.map((role) => {
              const isActive = activeUnifiedRole?.id === role.id;
              const config = getRoleDisplay(role.role_name);
              return (
                <Button
                  key={role.id}
                  type="button"
                  variant="ghost"
                  disabled={isActive || switchRoleMutation.isPending}
                  onClick={() => {
                    switchRoleMutation.mutate({
                      role_id: role.id,
                      role_type: role.type,
                      organization_id: role.organization_id || undefined,
                    });
                    setShowRoleSwitcher(false);
                    onClose();
                  }}
                  className={`h-auto w-full justify-start gap-3 whitespace-normal rounded-xl px-2 py-2 text-left font-normal active:scale-100 ${
                    isActive
                      ? "bg-primary-50 ring-1 ring-primary-200 dark:bg-primary-900/30 dark:ring-primary-800"
                      : ""
                  } disabled:opacity-60`}
                >
                  <span className={`w-9 h-9 rounded-full flex items-center justify-center ${ROLE_BADGE_CLASS}`}>
                    <config.icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${isActive ? "text-primary-700 dark:text-primary-300" : "text-foreground"}`}>
                      {config.label}
                    </p>
                    {role.organization_name && (
                      <p className="text-xs text-muted-foreground truncate">{role.organization_name}</p>
                    )}
                  </div>
                  {isActive && (
                    <div className="w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                  )}
                </Button>
              );
            })}
          </div>
        )}
      </div>
    )}

    <div className="py-2">
      {/* 640–767px: chuông + giỏ hàng (md:) chưa hiện và hamburger đã ẩn -> đưa vào đây (F-04). */}
      <div className="md:hidden">
        <HeaderQuickLinks
          isStudent={isStudent}
          unreadCount={unreadCount}
          onNavigate={() => onClose()}
        />
      </div>
      {userMenuItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted transition-colors"
            onClick={() => onClose()}
          >
            <Icon className="w-5 h-5 text-muted-foreground" />
            <span className="text-sm text-foreground">{item.label}</span>
          </Link>
        );
      })}
    </div>

    <div className="border-t pt-2">
      <Button
        type="button"
        variant="destructiveGhost"
        className="h-auto w-full justify-start gap-3 rounded-none px-4 py-2.5 font-normal active:scale-100 disabled:opacity-60"
        onClick={() => {
          onClose();
          logoutMutation.mutate();
        }}
        disabled={logoutMutation.isPending}
      >
        <LogOut className="w-5 h-5" />
        <span className="text-sm">Đăng xuất</span>
      </Button>
    </div>
    </>
  );
}
