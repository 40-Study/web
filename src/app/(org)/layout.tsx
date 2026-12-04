"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Building2, LogOut, Settings } from "lucide-react";

import { RoleGuard } from "@/components/guards";
import { CommandPalette } from "@/components/layout/command-palette";
import { RoleSwitchList } from "@/components/layout/role-switch-list";
import { OrgAreaGate } from "@/components/org/org-area-gate";
import { PlatformFeeLockGuard } from "@/components/platform-fee/platform-fee-lock-guard";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useLogout } from "@/hooks/queries/use-auth";
import { orgMenu, type OrgMenuItem } from "@/lib/org-menu";
import { normalizeRole } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Khu quản lý tổ chức cho chủ/quản trị tổ chức (ORG_OWNER), tách khỏi khu /admin của quản trị hệ thống:
 * ORG_OWNER chỉ có quyền phạm vi tổ chức (ORG_MEMBERS_MANAGE, ...) nên /admin/** không có gì dùng được cho vai này
 * (xem (admin)/layout.tsx), còn /org/** chỉ dùng đúng các API mà quyền đó cho phép.
 */
export default function OrgLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, activeOrg, sessionStatus, activeRole } = useAuthStore();
  const logoutMutation = useLogout();
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const isActive = (item: OrgMenuItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
  const currentSection = orgMenu.find(isActive)?.label ?? "Quản lý tổ chức";
  const normalizedRole = normalizeRole(activeRole);

  // QA-B-27: đã đăng nhập bằng vai khác (vd Giảng viên) thì hiện lối chuyển sang vai Chủ tổ chức (hoặc lý do không
  // vào được) thay vì để RoleGuard đẩy sang /403. Chưa đăng nhập / chưa chọn vai vẫn đi qua RoleGuard như cũ.
  if (sessionStatus === "authenticated" && normalizedRole && normalizedRole !== "ORG_OWNER") {
    return <OrgAreaGate />;
  }

  return (
    <RoleGuard roles={["ORG_OWNER"]} redirectTo={`/login?redirect=${encodeURIComponent(pathname)}`}>
      <div className="flex min-h-screen bg-background">
        <aside className="hidden w-64 shrink-0 border-r border-border bg-card md:flex md:flex-col">
          <div className="border-b border-border px-5 py-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Quản lý tổ chức</p>
            <h2 className="mt-1 flex items-center gap-2 font-heading text-lg font-semibold text-foreground">
              <Building2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="truncate">{activeOrg?.name || "Tổ chức của bạn"}</span>
            </h2>
          </div>
          <nav className="space-y-2 p-3" aria-label="Menu tổ chức">
            {orgMenu.map((item) => (
              <Button
                key={item.href}
                asChild
                variant="ghost"
                className={cn(
                  "h-auto w-full justify-start gap-3 px-3 py-2 text-sm",
                  isActive(item)
                    ? "bg-primary-50 text-primary-700 hover:bg-primary-50 dark:bg-primary-900/30 dark:text-primary-300"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Link href={item.href} aria-current={isActive(item) ? "page" : undefined}>
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </Link>
              </Button>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 border-b border-border bg-card">
            <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 md:px-6">
              {/* QA-C-18: tên tổ chức đã ở sidebar; header desktop chỉ ghi mục đang xem. Mobile không có sidebar nên
                  vẫn ghi tên tổ chức ở dòng phụ. */}
              <div className="min-w-0">
                <h1 className="truncate font-heading text-base font-semibold text-foreground">{currentSection}</h1>
                <p className="truncate text-xs text-muted-foreground md:hidden">{activeOrg?.name || "Tổ chức của bạn"}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <CommandPalette items={orgMenu} areaLabel="khu quản lý tổ chức" />
                <DropdownMenu open={isProfileOpen} onOpenChange={setIsProfileOpen}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-auto gap-2 px-2 py-1.5 font-normal">
                      <Avatar src={user?.avatar} fallback={user?.name || "TC"} size="sm" />
                      <span className="hidden text-sm font-medium md:inline">{user?.name || "Chủ tổ chức"}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-2rem)] rounded-2xl py-2">
                    {/* QA-C-05: chuyển tổ chức/vai (vd về Quản trị hệ thống, Giảng viên) ngay trong khu /org. Tự ẩn khi
                        chỉ có một vai. */}
                    <RoleSwitchList onSwitch={() => setIsProfileOpen(false)} className="mb-1 border-b border-border px-2 pb-2" />
                    <DropdownMenuItem asChild className="px-4 py-2">
                      <Link href="/settings">
                        <Settings className="h-4 w-4" aria-hidden="true" />
                        Tài khoản
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={logoutMutation.isPending}
                      onSelect={() => logoutMutation.mutate()}
                      className="px-4 py-2 text-red-600 focus:bg-red-50 focus:text-red-600 dark:text-red-400 dark:focus:bg-red-950/40 dark:focus:text-red-400"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Đăng xuất
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <nav className="flex gap-2 overflow-x-auto border-t border-border px-4 py-2 md:hidden" aria-label="Menu tổ chức">
              {orgMenu.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item) ? "page" : undefined}
                  className={cn(
                    "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium",
                    isActive(item)
                      ? "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
            {/* Phí sàn của trung tâm: banner nhắc hạn / khoá, và chuyển về trang Phí sàn khi hết hạn. */}
            <PlatformFeeLockGuard feeHref="/org/platform-fee" />
            {children}
          </main>
        </div>
      </div>
    </RoleGuard>
  );
}
