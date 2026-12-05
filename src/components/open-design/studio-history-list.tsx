"use client";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DesignProject } from "@/lib/open-design/project";

/** Danh sách hội thoại dùng chung cho ngăn trượt (mobile) và panel lịch sử (desktop). */
export function StudioHistoryList({
  projects,
  selectedID,
  locked,
  onSelect,
  onDelete,
}: {
  projects: DesignProject[];
  selectedID: string | null;
  locked: boolean;
  onSelect: (project: DesignProject) => void;
  onDelete: () => void;
}) {
  return (
    <ul className="space-y-0.5">
      {projects.map((item) => {
        const current = item.id === selectedID;
        return (
          <li
            key={item.id}
            aria-current={current ? "true" : undefined}
            className={cn("group flex items-center rounded-lg transition-colors", current ? "bg-primary/10" : "hover:bg-muted")}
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
  );
}
