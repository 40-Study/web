"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth.store";
import { useSidebarStore } from "@/stores/sidebar.store";
import { TEACHER_MENU_ITEMS, type TeacherMenuBadge } from "./teacher-menu";
import { TeacherMenuBadgeView } from "./teacher-nav-badges";
import { groupStudentMenuItems, type StudentMenuBadge } from "./student-menu";
import { StudentMenuBadgeView } from "./student-nav-badges";
import { SidebarGroupHeading } from "./sidebar-group-heading";
import { useVisibleStudentMenuItems } from "./use-student-menu";
import { normalizeRole } from "@/lib/routes";

interface SidebarNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: StudentMenuBadge;
  teacherBadge?: TeacherMenuBadge;
}

interface SidebarSection {
  key: string;
  /** Tiêu đề nhóm (chỉ menu học viên); không có thì danh sách phẳng như trước. */
  label?: string;
  items: SidebarNavItem[];
}

export function Sidebar() {
  const pathname = usePathname();
  const { activeRole } = useAuthStore();
  const { isCollapsed, toggle, closedGroups, toggleGroup } = useSidebarStore();
  const isExpanded = !isCollapsed; // sidebar.store.ts dùng chung 1 API isCollapsed (mục 14)
  const normalizedRole = normalizeRole(activeRole);
  // Menu khung dùng chung (học viên, phụ huynh, khách) đọc một nguồn `student-menu.ts`; luôn gọi hook (quy tắc hook).
  const { items: studentItems, navRole } = useVisibleStudentMenuItems();

  // B-11: giảng viên ghé trang dùng chung (/messages, /notifications, /settings...) phải thấy menu GIẢNG VIÊN, không
  // phải menu học viên, nếu không họ mất đường quay về khu /teacher.
  // Học viên thấy menu chia nhóm (Học tập / Giao lưu / Khác); khách và phụ huynh ít mục nên giữ danh sách phẳng như cũ.
  const sections: SidebarSection[] =
    normalizedRole === "TEACHER"
      ? [{ key: "teacher", items: TEACHER_MENU_ITEMS.map(({ badgeKey, ...item }) => ({ ...item, teacherBadge: badgeKey })) }]
      : navRole === "STUDENT"
        ? groupStudentMenuItems(studentItems)
        : [{ key: "flat", items: studentItems }];

  return (
    <aside className={cn(
      "fixed left-0 top-16 bottom-0 bg-card border-r border-border z-40 hidden lg:flex flex-col transition-all duration-200 motion-reduce:transition-none",
      isExpanded ? "w-48" : "w-[60px]",
    )}>
      {/* Nav items */}
      <nav aria-label="Điều hướng chính" className="flex-1 flex flex-col gap-1 px-2 py-3 overflow-y-auto overflow-x-hidden">
        {sections.map((section, index) => {
          const isActiveHref = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
          const hasActive = section.items.some((item) => isActiveHref(item.href));
          // Chỉ thu/mở được khi sidebar mở rộng và nhóm có tiêu đề; dạng icon (60px) luôn hiện đủ mục.
          const collapsible = !!section.label && isExpanded;
          const open = !collapsible || hasActive || !closedGroups.includes(section.key);
          const listId = `sidebar-group-${section.key}`;
          return (
          <div key={section.key} role={section.label ? "group" : undefined} aria-label={section.label} className="flex flex-col gap-1">
            {section.label && (isExpanded ? (
              <SidebarGroupHeading
                label={section.label}
                open={open}
                controls={listId}
                onToggle={() => toggleGroup(section.key)}
                locked={hasActive}
                hiddenBadges={open ? [] : section.items.flatMap((item) => (item.badge ? [item.badge] : []))}
                first={index === 0}
              />
            ) : (
              index > 0 && <hr aria-hidden="true" className="mx-2 my-2 border-border" />
            ))}
            {open && (
            <div id={listId} className="flex flex-col gap-1">
            {section.items.map((item) => {
              const isActive = isActiveHref(item.href);
              const Icon = item.icon;
              return (
                <Button
                  key={item.href}
                  asChild
                  variant="ghost"
                  className={cn(
                    "h-10 w-full justify-start gap-3 px-3 font-normal",
                    !isExpanded && "justify-center px-0",
                    isActive
                      ? "bg-primary-50 text-primary-700 hover:bg-primary-50 hover:text-primary-700 dark:bg-primary-900/30 dark:text-primary-300 dark:hover:bg-primary-900/30"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Link
                    href={item.href}
                    title={item.label}
                    aria-label={isExpanded || item.teacherBadge ? undefined : item.label}
                    aria-current={isActive ? "page" : undefined}
                  >
                    {/* Có badge: tên link = nhãn + số việc (aria-label sẽ che mất phần số). */}
                    {!isExpanded && item.teacherBadge && <span className="sr-only">{item.label}</span>}
                    <span className="relative shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                      <StudentMenuBadgeView badge={item.badge} />
                      <TeacherMenuBadgeView badge={item.teacherBadge} collapsed />
                    </span>
                    {isExpanded && <span className="text-sm font-medium truncate">{item.label}</span>}
                  </Link>
                </Button>
              );
            })}
            </div>
            )}
          </div>
          );
        })}
      </nav>

      {/* Toggle button - centered vertically on the right edge */}
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={toggle}
        className={cn(
          "absolute top-1/2 -translate-y-1/2 -right-3 z-50",
          "h-6 w-6 rounded-full bg-card shadow-xs",
          "hover:bg-muted",
          "text-muted-foreground hover:text-foreground",
        )}
        title={isExpanded ? "Thu gọn" : "Mở rộng"}
        aria-label={isExpanded ? "Thu gọn menu" : "Mở rộng menu"}
      >
        {isExpanded ? <ChevronLeft className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </Button>

    </aside>
  );
}
