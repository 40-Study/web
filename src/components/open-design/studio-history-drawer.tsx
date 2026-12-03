"use client";
import { useEffect, useRef } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DesignProject } from "@/lib/open-design/project";

export const HISTORY_DRAWER_ID = "studio-history-drawer";

/** Ngăn lịch sử hội thoại trượt từ trái, phủ lên vùng làm việc (mọi cỡ màn hình). */
export function StudioHistoryDrawer({
  open,
  onClose,
  projects,
  selectedID,
  locked,
  canCreate,
  onNew,
  onSkills,
  onSelect,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  projects: DesignProject[];
  selectedID: string | null;
  locked: boolean;
  canCreate: boolean;
  onNew: () => void;
  onSkills: () => void;
  onSelect: (project: DesignProject) => void;
  onDelete: () => void;
}) {
  const drawer = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    // Mở ngăn: nhớ nút đã mở, chuyển tiêu điểm vào ngăn; đóng ngăn: trả tiêu điểm về nút đó.
    opener.current = document.activeElement as HTMLElement | null;
    drawer.current?.focus();
    return () => opener.current?.focus?.();
  }, [open]);
  return (
    <>
      {open && (
        <button
          type="button"
          className="absolute inset-0 z-30 cursor-default rounded-card bg-background/70 backdrop-blur-[2px]"
          aria-label="Đóng thanh hội thoại"
          onClick={onClose}
        />
      )}
      <aside
        ref={drawer}
        id={HISTORY_DRAWER_ID}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
        aria-label="Hội thoại AI"
        className={cn(
          "absolute inset-y-0 left-0 z-40 flex w-72 outline-none max-w-[88%] flex-col rounded-card border bg-card shadow-overlay transition-transform duration-200 motion-reduce:transition-none",
          open ? "translate-x-0" : "pointer-events-none invisible -translate-x-[110%]"
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-base font-semibold">Hội thoại</h2>
          <Button size="sm" disabled={locked || !canCreate} onClick={onNew}>
            <Plus className="mr-1.5 h-4 w-4" />
            Mới
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
            Hội thoại gần đây
          </p>
          <ul className="space-y-0.5">
            {projects.map((item) => {
              const current = item.id === selectedID;
              return (
                <li
                  key={item.id}
                  aria-current={current ? "true" : undefined}
                  className={cn(
                    "group flex items-center rounded-lg transition-colors",
                    current ? "bg-primary/10" : "hover:bg-muted"
                  )}
                >
                  <button
                    type="button"
                    disabled={locked}
                    title={item.title}
                    className={cn(
                      "min-w-0 flex-1 truncate rounded-lg px-3 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60",
                      current ? "font-medium text-primary" : "text-foreground"
                    )}
                    onClick={() => onSelect(item)}
                  >
                    {item.title}
                  </button>
                  {current && (
                    <button
                      type="button"
                      disabled={locked}
                      aria-label="Xoá hội thoại"
                      className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-background hover:text-red-600 disabled:opacity-50"
                      onClick={onDelete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="border-t p-2">
          <Button variant="ghost" className="w-full justify-start" disabled={locked} onClick={onSkills}>
            <Sparkles className="mr-2 h-4 w-4" />
            Skills
          </Button>
        </div>
      </aside>
    </>
  );
}
