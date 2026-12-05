"use client";
import { History, PanelRight, Plus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { HISTORY_DRAWER_ID } from "./studio-history-drawer";

/**
 * Thanh công cụ mảnh trên cùng của AI Studio (một hàng, có viền dưới, sát mép khung): lịch sử, tiêu đề (kèm tên cuộc
 * hội thoại), trạng thái AI, Tạo mới, Skills và Kết quả. Không có khối tiêu đề trang như các trang giảng viên khác.
 */
export function StudioToolbar({
  subtitle,
  configured,
  locked,
  canCreate,
  showResult,
  onShowResult,
  onHistory,
  historyOpen,
  onNew,
  onSkills,
}: {
  subtitle: string;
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
}) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-2 sm:px-3">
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
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <h1 className="shrink-0 text-base font-semibold leading-none">AI Studio</h1>
        {subtitle && (
          <p className="min-w-0 truncate text-sm text-muted-foreground" title={subtitle}>
            {subtitle}
          </p>
        )}
      </div>
      <Badge variant="outline" className="shrink-0 gap-1.5 bg-card px-2.5 py-0.5 text-muted-foreground" role="status">
        <span className={cn("h-2 w-2 rounded-full", configured ? "bg-green-500" : "bg-amber-500")} />
        <span className="max-sm:sr-only">{configured ? "ForteX AI" : "Chưa cấu hình AI"}</span>
      </Badge>
      <Button
        variant="outline"
        size="sm"
        aria-label="Tạo mới"
        className="shrink-0 max-sm:w-9 max-sm:px-0"
        disabled={locked || !canCreate}
        onClick={onNew}
      >
        <Plus className="h-4 w-4 sm:mr-1.5" />
        <span className="max-sm:sr-only">Tạo mới</span>
      </Button>
      <Button
        variant="outline"
        size="sm"
        aria-label="Skills"
        className="shrink-0 max-sm:w-9 max-sm:px-0"
        disabled={locked}
        onClick={onSkills}
      >
        <Sparkles className="h-4 w-4 sm:mr-1.5" />
        <span className="max-sm:sr-only">Skills</span>
      </Button>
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
    </header>
  );
}
