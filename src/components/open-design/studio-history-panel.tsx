"use client";
import { MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { StudioHistoryNav, type StudioHistoryNavProps } from "./studio-history-nav";

/** Số hội thoại gần nhất hiện thành biểu tượng khi panel thu gọn. */
const RAIL_ITEMS = 8;

type Props = StudioHistoryNavProps & {
  collapsed: boolean;
  animate: boolean;
  onToggle: () => void;
};

/** Nút biểu tượng có Tooltip (thanh thu gọn). */
function RailButton({ label, children, ...props }: { label: string; children: React.ReactNode } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Panel AI Studio bên trái (desktop), đóng mở như sidebar của ứng dụng: mở rộng là tiêu đề, các hàng điều hướng và danh
 * sách hội thoại gần đây; thu gọn là thanh biểu tượng (mở, tạo mới, vài hội thoại gần nhất, Skills) với tooltip. Mobile
 * dùng ngăn trượt cùng nội dung.
 */
export function StudioHistoryPanel({ collapsed, animate, onToggle, ...nav }: Props) {
  const { projects, selectedID, locked, canCreate, onNew, onSkills, onSelect } = nav;
  const toggleLabel = collapsed ? "Mở rộng lịch sử" : "Thu gọn lịch sử";
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <TooltipProvider delayDuration={150}>
    <aside
      aria-label="Lịch sử hội thoại"
      className={cn(
        "flex shrink-0 flex-col border-r bg-muted/30",
        collapsed ? "w-12" : "w-[300px]",
        animate && "transition-[width] duration-200 motion-reduce:transition-none"
      )}
    >
      <div className={cn("flex shrink-0 items-center gap-1 p-2", collapsed ? "flex-col" : "justify-between pb-3 pl-5 pt-3")}>
        {!collapsed && <h2 className="truncate text-base font-semibold">AI Studio</h2>}
        <RailButton label={toggleLabel} aria-expanded={!collapsed} className="h-8 w-8 text-muted-foreground" onClick={onToggle}>
          <ToggleIcon className="h-5 w-5" />
        </RailButton>
        {collapsed && (
          <RailButton label="Hội thoại mới" className="h-8 w-8 text-muted-foreground" disabled={locked || !canCreate} onClick={onNew}>
            <Plus className="h-5 w-5" />
          </RailButton>
        )}
      </div>
      {collapsed ? (
        <>
          <nav aria-label="Hội thoại gần đây" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-2 pb-2">
            {projects.slice(0, RAIL_ITEMS).map((item) => {
              const current = item.id === selectedID;
              return (
                <RailButton
                  key={item.id}
                  label={item.title}
                  aria-current={current ? "true" : undefined}
                  disabled={locked}
                  className={cn("h-8 w-8 shrink-0", current ? "bg-muted text-foreground" : "text-muted-foreground")}
                  onClick={() => onSelect(item)}
                >
                  <MessageSquare className="h-4 w-4" />
                </RailButton>
              );
            })}
          </nav>
          <div className="flex shrink-0 justify-center border-t p-2">
            <RailButton label="Skills" className="h-8 w-8 text-muted-foreground" disabled={locked} onClick={onSkills}>
              <Sparkles className="h-4 w-4" />
            </RailButton>
          </div>
        </>
      ) : (
        <StudioHistoryNav {...nav} />
      )}
    </aside>
    </TooltipProvider>
  );
}
