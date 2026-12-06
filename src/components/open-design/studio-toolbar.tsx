"use client";
import type { ReactNode } from "react";
import { ChevronDown, History, PanelRight, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { HISTORY_DRAWER_ID } from "./studio-history-drawer";

const MENU_ITEM = "gap-2.5 rounded-lg px-3 py-2 text-sm";

/**
 * Thanh trên cùng mảnh của AI Studio, không viền: nút lịch sử (mobile) và tiêu đề "ForteX AI" kèm mũi tên mở menu (trạng
 * thái AI, Tạo mới, Skills, Kết quả). Nút "Kết quả" hiện bên phải khi có bản nháp mà panel đang đóng.
 */
export function StudioToolbar({
  configured,
  locked,
  canCreate,
  showResult,
  onShowResult,
  onHistory,
  historyOpen,
  onNew,
  onSkills,
  actions,
}: {
  configured: boolean;
  locked: boolean;
  canCreate: boolean;
  /** Có bản nháp nhưng panel kết quả đang đóng: hiện nút mở lại. */
  showResult: boolean;
  onShowResult: () => void;
  onHistory: () => void;
  historyOpen: boolean;
  onNew: () => void;
  onSkills: () => void;
  /** Hành động bên phải (vd. Dạy ngay, chuông, menu "…" của giảng viên) thay cho Header chung. */
  actions?: ReactNode;
}) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 bg-background px-2 sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 shrink-0 lg:hidden"
        aria-label="Lịch sử hội thoại"
        aria-expanded={historyOpen}
        aria-controls={HISTORY_DRAWER_ID}
        onClick={onHistory}
      >
        <History className="h-5 w-5" />
      </Button>
      <DropdownMenu modal={false}>
        <h1 className="min-w-0">
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-9 gap-1.5 rounded-lg px-2.5 text-lg font-semibold">
              ForteX AI
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
        </h1>
        <DropdownMenuContent align="start" className="w-60 rounded-xl p-1 shadow-raised">
          <DropdownMenuLabel role="status" className="flex items-center gap-2 px-3 py-2 text-xs font-normal text-muted-foreground">
            <span className={cn("h-2 w-2 rounded-full", configured ? "bg-green-500" : "bg-amber-500")} />
            {configured ? "ForteX AI sẵn sàng" : "Chưa cấu hình AI"}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={MENU_ITEM} disabled={locked || !canCreate} onSelect={onNew}>
            <Plus className="h-4 w-4" />
            Tạo mới
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} disabled={locked} onSelect={onSkills}>
            <Sparkles className="h-4 w-4" />
            Skills
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="flex-1" />
      {showResult && (
        <Button
          variant="outline"
          size="sm"
          aria-label="Xem kết quả"
          data-studio-result-trigger=""
          className="shrink-0 max-sm:w-9 max-sm:px-0"
          onClick={onShowResult}
        >
          <PanelRight className="h-4 w-4 sm:mr-1.5" />
          <span className="max-sm:sr-only">Kết quả</span>
        </Button>
      )}
      {actions}
    </header>
  );
}
