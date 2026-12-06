"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuthStore } from "@/stores";
import { Avatar } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useTeacherSidebarCollapsed } from "./use-teacher-sidebar-collapsed";
import { TEACHER_MENU_ITEMS } from "./teacher-menu";
import { TeacherMenuBadgeView } from "./teacher-nav-badges";
import { isTeacherStudioPath } from "./teacher-studio-route";
import { ForteXLogoIcon } from "@/components/landing/fortex-logo-icon";
import { siteConfig } from "@/lib/constants";
import { getRoleHomeRoute } from "@/lib/routes";
import { Button } from "@/components/ui/button";

interface TeacherSidebarProps {
    className?: string;
}

const menuItems = TEACHER_MENU_ITEMS;

export function TeacherSidebar({ className }: TeacherSidebarProps) {
    const { user } = useAuthStore();
    const pathname = usePathname();
    const { collapsed: isCollapsed, toggle, animate } = useTeacherSidebarCollapsed(pathname);
    const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose;
    const toggleLabel = isCollapsed ? "Mở rộng menu" : "Thu gọn menu";
    // AI Studio không có Header chung: thanh này chạy từ đỉnh màn hình và mang logo ở đầu.
    const studio = isTeacherStudioPath(pathname);

    return (
        <TooltipProvider delayDuration={150}>
        <aside
            role="complementary"
            aria-label="Thanh điều hướng giáo viên"
            className={cn(
                "hidden lg:flex flex-col border-r bg-background sticky",
                studio ? "top-0 h-dvh" : "top-16 h-[calc(100dvh-4rem)]",
                animate && "transition-all duration-300 motion-reduce:transition-none",
                isCollapsed ? "w-14" : "w-64",
                className
            )}
        >
            {studio && (
                <div className={cn("flex h-14 shrink-0 items-center gap-2 px-3", isCollapsed && "justify-center px-0")}>
                    <Link
                        href={getRoleHomeRoute("TEACHER")}
                        aria-label={siteConfig.name}
                        className="flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <ForteXLogoIcon size={32} className="text-foreground" />
                        {!isCollapsed && (
                            <span className="font-heading text-xl font-bold tracking-tight text-foreground">{siteConfig.name}</span>
                        )}
                    </Link>
                </div>
            )}
            <nav
                className="flex-1 space-y-1 p-2 overflow-y-auto"
                role="navigation"
                aria-label="Menu giáo viên"
            >
                {menuItems.map((item) => {
                    const isActive =
                        pathname === item.href ||
                        (item.href !== "/teacher/schedule" && pathname.startsWith(item.href));

                    const button = (
                        <Button
                            asChild
                            variant="ghost"
                            className={cn(
                                "h-auto min-h-[44px] w-full justify-start gap-3 rounded-md px-3 py-2 text-sm",
                                isActive
                                    ? "bg-primary-100 text-primary-700 hover:bg-primary-100 hover:text-primary-700 dark:bg-primary-900/50 dark:text-primary-300 dark:hover:bg-primary-900/50"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                isCollapsed && "justify-center px-0"
                            )}
                        >
                            <Link
                                href={item.href}
                                aria-current={isActive ? "page" : undefined}
                            >
                                {/* Thu gọn: nhãn cho trình đọc màn hình, đứng trước số việc của badge. */}
                                {isCollapsed && <span className="sr-only">{item.label}</span>}
                                <span className="relative shrink-0">
                                    <item.icon className="h-5 w-5" aria-hidden="true" />
                                    {isCollapsed && <TeacherMenuBadgeView badge={item.badgeKey} collapsed />}
                                </span>
                                {!isCollapsed && <span className="truncate">{item.label}</span>}
                                {!isCollapsed && <TeacherMenuBadgeView badge={item.badgeKey} />}
                            </Link>
                        </Button>
                    );

                    // Thu gọn: nhãn hiện ở tooltip (cả khi lấy nét bằng bàn phím); mở rộng thì nhãn đã nằm trong dòng.
                    return isCollapsed ? (
                        <Tooltip key={item.href}>
                            <TooltipTrigger asChild>{button}</TooltipTrigger>
                            <TooltipContent side="right">{item.label}</TooltipContent>
                        </Tooltip>
                    ) : (
                        <React.Fragment key={item.href}>{button}</React.Fragment>
                    );
                })}
            </nav>

            {/* Thu gọn thành thanh biểu tượng / mở rộng lại; ghi nhớ theo từng phạm vi (Studio và các trang khác). */}
            <div className={cn("shrink-0 border-t p-2", isCollapsed && "flex justify-center")}>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={toggle}
                            aria-label={toggleLabel}
                            aria-expanded={!isCollapsed}
                            className={cn("h-9 w-9 text-muted-foreground hover:text-foreground", !isCollapsed && "ml-auto")}
                        >
                            <ToggleIcon className="h-5 w-5" aria-hidden="true" />
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent side="right">{toggleLabel}</TooltipContent>
                </Tooltip>
            </div>

            {/* User Profile at Bottom */}
            <div className="border-t p-3 shrink-0">
                <div className={cn(
                    "flex items-center gap-3 rounded-lg p-2 hover:bg-muted transition-colors",
                    isCollapsed && "justify-center"
                )}>
                    <Avatar
                        src={user?.avatar}
                        fallback={user?.name || "GV"}
                        size="sm"
                    />
                    {!isCollapsed && (
                        <div className="flex flex-col overflow-hidden">
                            <span className="text-sm font-medium truncate">
                                {user?.name || "Giảng viên"}
                            </span>
                            <span className="text-xs text-muted-foreground truncate">
                                Giảng viên
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </aside>
        </TooltipProvider>
    );
}
