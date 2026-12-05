"use client";
import { useState } from "react";
import { MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { DesignProject } from "@/lib/open-design/project";
import { StudioHistoryList } from "./studio-history-list";

/** Số hội thoại gần nhất hiện thành biểu tượng khi panel thu gọn. */
const RAIL_ITEMS = 8;

type Props = {
  collapsed: boolean;
  animate: boolean;
  onToggle: () => void;
  projects: DesignProject[];
  selectedID: string | null;
  locked: boolean;
  canCreate: boolean;
  onNew: () => void;
  onSkills: () => void;
  onSelect: (project: DesignProject) => void;
  onDelete: () => void;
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
 * Panel lịch sử hội thoại bên trái AI Studio (desktop), đóng mở như sidebar của ứng dụng: mở rộng là danh sách có tìm
 * kiếm, thu gọn là thanh biểu tượng (mở, tạo mới, vài hội thoại gần nhất, Skills) với tooltip. Mobile dùng ngăn trượt.
 */
export function StudioHistoryPanel({ collapsed, animate, onToggle, projects, selectedID, locked, canCreate, onNew, onSkills, onSelect, onDelete }: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const shown = q ? projects.filter((p) => p.title.toLocaleLowerCase().includes(q)) : projects;
  const toggleLabel = collapsed ? "Mở rộng lịch sử" : "Thu gọn lịch sử";
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <TooltipProvider delayDuration={150}>
    <aside
      aria-label="Lịch sử hội thoại"
      className={cn(
        "flex shrink-0 flex-col border-r bg-background",
        collapsed ? "w-12" : "w-64",
        animate && "transition-[width] duration-200 motion-reduce:transition-none"
      )}
    >
      <div className={cn("flex shrink-0 items-center gap-1 p-2", collapsed ? "flex-col" : "justify-between pl-4")}>
        {!collapsed && <h2 className="truncate text-sm font-semibold">Hội thoại</h2>}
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
        <nav aria-label="Hội thoại gần đây" className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto px-2 pb-2">
          {projects.slice(0, RAIL_ITEMS).map((item) => {
            const current = item.id === selectedID;
            return (
              <RailButton
                key={item.id}
                label={item.title}
                aria-current={current ? "true" : undefined}
                disabled={locked}
                className={cn("h-8 w-8 shrink-0", current ? "bg-primary/10 text-primary" : "text-muted-foreground")}
                onClick={() => onSelect(item)}
              >
                <MessageSquare className="h-4 w-4" />
              </RailButton>
            );
          })}
        </nav>
      ) : (
        <>
          <div className="space-y-2 px-2 pb-2">
            <Button variant="outline" size="sm" className="w-full justify-start" disabled={locked || !canCreate} onClick={onNew}>
              <Plus className="mr-1.5 h-4 w-4" />
              Hội thoại mới
            </Button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Tìm hội thoại"
                placeholder="Tìm hội thoại…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-8 pl-8 text-sm"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Hội thoại gần đây</p>
            <StudioHistoryList projects={shown} selectedID={selectedID} locked={locked} onSelect={onSelect} onDelete={onDelete} />
            {q && shown.length === 0 && <p className="px-2 py-3 text-sm text-muted-foreground">Không có hội thoại nào khớp.</p>}
          </div>
        </>
      )}
      <div className={cn("shrink-0 border-t p-2", collapsed && "flex justify-center")}>
        {collapsed ? (
          <RailButton label="Skills" className="h-8 w-8 text-muted-foreground" disabled={locked} onClick={onSkills}>
            <Sparkles className="h-4 w-4" />
          </RailButton>
        ) : (
          <Button variant="ghost" size="sm" className="w-full justify-start" disabled={locked} onClick={onSkills}>
            <Sparkles className="mr-2 h-4 w-4" />
            Skills
          </Button>
        )}
      </div>
    </aside>
    </TooltipProvider>
  );
}
