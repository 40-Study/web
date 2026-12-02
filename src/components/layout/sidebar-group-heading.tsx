"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StudentMenuBadge } from "./student-menu";
import { StudentMenuBadgeView } from "./student-nav-badges";

interface SidebarGroupHeadingProps {
  label: string;
  open: boolean;
  /** Id vùng mục của nhóm (aria-controls). */
  controls: string;
  onToggle: () => void;
  /** Nhóm chứa trang đang mở thì luôn mở: không cho thu lại để mục đang chọn không biến mất. */
  locked: boolean;
  /** Badge của các mục đang bị ẩn (vd. lời mời kết bạn): hiện ở tiêu đề để nhóm thu lại không giấu thông báo. */
  hiddenBadges: StudentMenuBadge[];
  first: boolean;
}

/** Tiêu đề nhóm menu học viên, bấm để thu/mở nhóm. */
export function SidebarGroupHeading({ label, open, controls, onToggle, locked, hiddenBadges, first }: SidebarGroupHeadingProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={locked}
      aria-expanded={open}
      aria-controls={controls}
      className={cn(
        "flex min-h-8 items-center gap-1 rounded-md px-3 pb-1 text-left text-xs font-medium text-muted-foreground",
        "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-default disabled:hover:text-muted-foreground",
        !first && "mt-3",
      )}
    >
      <span className="flex-1">{label}</span>
      {hiddenBadges.map((badge) => (
        <span key={badge} className="relative mr-2 h-3 w-3">
          <StudentMenuBadgeView badge={badge} />
        </span>
      ))}
      {!locked && (
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform motion-reduce:transition-none", !open && "-rotate-90")} aria-hidden="true" />
      )}
    </button>
  );
}
