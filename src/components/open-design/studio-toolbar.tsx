"use client";
import { History, Plus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { HISTORY_DRAWER_ID } from "./studio-history-drawer";

/** Đầu trang AI Studio: tiêu đề cùng kiểu các trang giảng viên khác, nút lịch sử / tạo mới / skills, trạng thái AI. */
export function StudioToolbar({
  subtitle,
  configured,
  locked,
  canCreate,
  showViewSwitch,
  mobileView,
  onMobileView,
  onHistory,
  historyOpen,
  onNew,
  onSkills,
}: {
  subtitle: string;
  configured: boolean;
  locked: boolean;
  canCreate: boolean;
  /** Chỉ hiện khi đang trong hội thoại: trên màn hình hẹp, đổi giữa hội thoại và kết quả. */
  showViewSwitch: boolean;
  mobileView: "chat" | "result";
  onMobileView: (view: "chat" | "result") => void;
  onHistory: () => void;
  historyOpen: boolean;
  onNew: () => void;
  onSkills: () => void;
}) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Lịch sử hội thoại"
        aria-expanded={historyOpen}
        aria-controls={HISTORY_DRAWER_ID}
        onClick={onHistory}
      >
        <History className="h-5 w-5" />
      </Button>
      <div className="min-w-0 flex-1 basis-40">
        <h1 className="text-xl font-bold leading-tight sm:text-2xl">AI Studio</h1>
        <p className="truncate text-sm text-muted-foreground" title={subtitle}>
          {subtitle}
        </p>
      </div>
      <Badge variant="outline" className="gap-1.5 bg-card px-3 py-1 text-muted-foreground" role="status">
        <span className={cn("h-2 w-2 rounded-full", configured ? "bg-green-500" : "bg-amber-500")} />
        <span className="max-sm:sr-only">{configured ? "ForteX AI" : "Chưa cấu hình AI"}</span>
      </Badge>
      <Button
        variant="outline"
        size="sm"
        aria-label="Tạo mới"
        className="max-sm:w-9 max-sm:px-0"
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
        className="max-sm:w-9 max-sm:px-0"
        disabled={locked}
        onClick={onSkills}
      >
        <Sparkles className="h-4 w-4 sm:mr-1.5" />
        <span className="max-sm:sr-only">Skills</span>
      </Button>
      {showViewSwitch && (
        <ToggleGroup
          type="single"
          value={mobileView}
          onValueChange={(value) => value && onMobileView(value as "chat" | "result")}
          className="inline-flex basis-full justify-start gap-0 rounded-full bg-muted p-1 sm:basis-auto lg:hidden"
          aria-label="Màn hình"
        >
          {(
            [
              ["chat", "Hội thoại"],
              ["result", "Kết quả"],
            ] as const
          ).map(([value, label]) => (
            <ToggleGroupItem
              key={value}
              value={value}
              className="h-auto flex-1 rounded-full px-4 py-1.5 text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs sm:flex-none"
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
    </header>
  );
}
