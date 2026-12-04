"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useSidebarStore, useAuthStore } from "@/stores";
import { Avatar } from "@/components/ui/avatar";
import { TEACHER_MENU_ITEMS } from "./teacher-menu";
import { TeacherMenuBadgeView } from "./teacher-nav-badges";
import { Button } from "@/components/ui/button";

interface TeacherSidebarProps {
    className?: string;
}

const menuItems = TEACHER_MENU_ITEMS;

export function TeacherSidebar({ className }: TeacherSidebarProps) {
    const { isCollapsed, toggle } = useSidebarStore();
    const { user } = useAuthStore();
    const pathname = usePathname();

    return (
        <aside
            role="complementary"
            aria-label="Thanh điều hướng giáo viên"
            className={cn(
                "hidden lg:flex h-[calc(100dvh-4rem)] flex-col border-r bg-background transition-all duration-300 motion-reduce:transition-none sticky top-16",
                isCollapsed ? "w-16" : "w-64",
                className
            )}
        >
            <nav
                className="flex-1 space-y-1 p-2 overflow-y-auto"
                role="navigation"
                aria-label="Menu giáo viên"
            >
                {menuItems.map((item) => {
                    const isActive =
                        pathname === item.href ||
                        (item.href !== "/teacher/schedule" && pathname.startsWith(item.href));

                    return (
                        <Button
                            key={item.href}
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
                                title={isCollapsed ? item.label : undefined}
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
                })}
            </nav>

            {/* User Profile at Bottom */}
            <div className="mt-auto border-t p-3 shrink-0">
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
    );
}
