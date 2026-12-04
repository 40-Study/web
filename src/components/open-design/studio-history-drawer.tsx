"use client";
import { useRef } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { DesignProject } from "@/lib/open-design/project";

export const HISTORY_DRAWER_ID = "studio-history-drawer";

/** Ngăn lịch sử hội thoại trượt từ trái, phủ lên màn hình (mọi cỡ màn hình). */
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
  const drawer = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        ref={drawer}
        side="left"
        id={HISTORY_DRAWER_ID}
        aria-label="Hội thoại AI"
        aria-describedby={undefined}
        className="flex w-72 max-w-[88%] flex-col gap-0 p-0 outline-none"
        onOpenAutoFocus={(event) => {
          // Mở ngăn: nhớ nút đã mở, chuyển tiêu điểm vào ngăn; đóng ngăn: trả tiêu điểm về nút đó (không có Trigger nên Radix không tự trả).
          event.preventDefault();
          opener.current = document.activeElement as HTMLElement | null;
          drawer.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus?.();
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b py-3 pl-4 pr-12">
          <SheetTitle className="text-base font-semibold">Hội thoại</SheetTitle>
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
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={locked}
                    title={item.title}
                    className={cn(
                      "h-auto min-w-0 flex-1 justify-start px-3 py-2.5 text-left text-sm font-normal hover:bg-transparent focus-visible:ring-primary focus-visible:ring-offset-0 disabled:opacity-60",
                      current ? "font-medium text-primary" : "text-foreground"
                    )}
                    onClick={() => onSelect(item)}
                  >
                    <span className="truncate">{item.title}</span>
                  </Button>
                  {current && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={locked}
                      aria-label="Xoá hội thoại"
                      className="mr-1 h-8 w-8 shrink-0 text-muted-foreground hover:bg-background hover:text-red-600 disabled:opacity-50"
                      onClick={onDelete}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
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
      </SheetContent>
    </Sheet>
  );
}
