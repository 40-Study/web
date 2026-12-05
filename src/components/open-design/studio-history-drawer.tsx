"use client";
import { useRef } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { DesignProject } from "@/lib/open-design/project";
import { StudioHistoryList } from "./studio-history-list";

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
          <StudioHistoryList projects={projects} selectedID={selectedID} locked={locked} onSelect={onSelect} onDelete={onDelete} />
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
