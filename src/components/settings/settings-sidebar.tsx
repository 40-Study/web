"use client";

import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useLogout } from "@/hooks/queries/use-auth";
import {
  User,
  Bell,
  Palette,
  Shield,
  Link2,
  Smartphone,
  HelpCircle,
  LogOut,
  Users,
  Bot,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { canAccessStudentOnlyRoute, normalizeRole } from "@/lib/routes";
import { mapOrgRoleToSystemRole } from "@/lib/role-resolution";
import { useAuthStore } from "@/stores/auth.store";

export type SettingsSection =
  | "account"
  | "profile"
  | "notifications"
  | "appearance"
  | "privacy"
  | "devices"
  | "linked"
  | "ai-connect";

interface SettingsSidebarProps {
  activeSection: SettingsSection;
  onSectionChange: (section: SettingsSection) => void;
  className?: string;
}

interface NavItem {
  id: SettingsSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { id: "account", label: "Tài khoản", description: "Email, mật khẩu, bảo mật", icon: User },
  { id: "profile", label: "Hồ sơ", description: "Tên, ảnh đại diện, tiểu sử", icon: User },
  { id: "notifications", label: "Thông báo", description: "Email, push, nhắc nhở", icon: Bell },
  { id: "appearance", label: "Giao diện", description: "Chủ đề, phông chữ, ngôn ngữ", icon: Palette },
  { id: "privacy", label: "Quyền riêng tư", description: "Hiển thị hồ sơ, hoạt động", icon: Shield },
  { id: "devices", label: "Thiết bị", description: "Quản lý phiên đăng nhập", icon: Smartphone },
  { id: "linked", label: "Liên kết tài khoản", description: "Google, Facebook, GitHub", icon: Link2 },
  { id: "ai-connect", label: "Kết nối AI", description: "Claude, ChatGPT, Cursor qua MCP", icon: Bot },
];

export function SettingsSidebar({
  activeSection,
  onSectionChange,
  className,
}: SettingsSidebarProps) {
  const logoutMutation = useLogout();
  const activeRole = useAuthStore((s) => s.activeRole);
  const isParent = normalizeRole(activeRole) === "PARENT";
  // Q6-T03: giảng viên không có liên kết phụ huynh; cùng hàm với route guard nên mục menu và route không lệch nhau.
  const roles = useAuthStore((s) => s.roles);
  const showFamily = canAccessStudentOnlyRoute("/settings/family", mapOrgRoleToSystemRole(activeRole, roles) ?? activeRole);

  return (
    <nav aria-label="Mục cài đặt" className={cn("w-full md:w-72 shrink-0", className)}>
      <div className="bg-card rounded-2xl border border-border/70 p-2 shadow-sm">
        <div className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;

            return (
              <Button
                key={item.id}
                variant="ghost"
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  "h-auto w-full justify-start gap-3 whitespace-normal rounded-xl px-4 py-3 text-left text-base font-normal",
                  isActive
                    ? "bg-primary-50 text-primary-700 shadow-sm hover:bg-primary-50 hover:text-primary-700 dark:bg-primary-500/10 dark:text-primary-300 dark:hover:bg-primary-500/10 dark:hover:text-primary-300"
                    : "text-muted-foreground hover:bg-muted/50 hover:text-muted-foreground"
                )}
              >
                <div
                  className={cn(
                    "p-2 rounded-lg",
                    isActive ? "bg-primary-100 dark:bg-primary-500/15" : "bg-muted"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{item.label}</p>
                  <p
                    className={cn(
                      "text-xs truncate",
                      isActive ? "text-primary-700" : "text-muted-foreground"
                    )}
                  >
                    {item.description}
                  </p>
                </div>
              </Button>
            );
          })}
        </div>

        <div className="mt-2 pt-2 border-t border-border/70 space-y-1">
          {showFamily && (
            <Link
              href="/settings/family"
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-muted-foreground hover:bg-primary-50 hover:text-primary-700 transition-colors"
            >
              <div className="p-2 bg-primary-50 rounded-lg">
                <Users className="h-4 w-4 text-primary-600" />
              </div>
              <div className="min-w-0">
                <p className="font-medium">Gia đình</p>
                {/* E7 (QA vòng 2): phụ huynh thấy "Liên kết phụ huynh" là copy của học sinh. */}
                <p className="text-xs text-muted-foreground">{isParent ? "Con của tôi" : "Liên kết phụ huynh"}</p>
              </div>
            </Link>
          )}
          <Link
            href="/help"
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-muted-foreground hover:bg-muted/50 transition-colors"
          >
            <div className="p-2 bg-muted rounded-lg">
              <HelpCircle className="h-4 w-4" />
            </div>
            Trợ giúp & Hỗ trợ
          </Link>
          <Button
            variant="ghost"
            onClick={() => logoutMutation.mutate()}
            disabled={logoutMutation.isPending}
            className="h-auto w-full justify-start gap-3 rounded-xl px-4 py-3 text-sm font-normal text-red-700 hover:bg-red-50 hover:text-red-700"
          >
            <div className="p-2 bg-red-50 rounded-lg dark:bg-red-500/10">
              <LogOut className="h-4 w-4" />
            </div>
            Đăng xuất
          </Button>
        </div>
      </div>
    </nav>
  );
}
