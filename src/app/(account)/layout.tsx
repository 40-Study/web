"use client";

/**
 * Khu tài khoản dùng chung cho MỌI vai đã đăng nhập (GD0 W0d). Trang nhận quyền sở hữu tổ chức đặt ở đây, không ở
 * (org): (org)/layout chỉ cho vai Chủ tổ chức vào, mà người nhận thường đang dùng vai khác (giảng viên, giáo vụ, ...).
 * (app) cũng không hợp: nó chỉ cho học viên/giảng viên/phụ huynh và dựng menu học viên. Khung tối giản, không menu.
 */

import Link from "next/link";
import { LogOut } from "lucide-react";
import { RoleGuard } from "@/components/guards/role-guard";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/hooks/queries/use-auth";
import { siteConfig } from "@/lib/constants";
import { resolveHomeRoute } from "@/lib/role-resolution";
import { useAuthStore } from "@/stores/auth.store";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const activeRole = useAuthStore((s) => s.activeRole);
  const roles = useAuthStore((s) => s.roles);
  const logoutMutation = useLogout();

  return (
    <RoleGuard returnToCurrentPath>
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
            <Link
              href="/"
              className="font-heading text-lg font-bold text-primary-600 dark:text-primary-400"
            >
              {siteConfig.name}
            </Link>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">{user?.name}</span>
              <Button asChild variant="ghost" size="sm">
                <Link href={resolveHomeRoute(activeRole, roles ?? [])}>Về trang chủ</Link>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
              >
                <LogOut className="mr-1 h-4 w-4" aria-hidden="true" />
                Đăng xuất
              </Button>
            </div>
          </div>
        </header>
        <main id="main-content" className="mx-auto w-full max-w-3xl p-4 md:p-6">
          {children}
        </main>
      </div>
    </RoleGuard>
  );
}
