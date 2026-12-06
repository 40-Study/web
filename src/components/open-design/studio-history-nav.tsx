"use client";
import { useRef, useState } from "react";
import { PanelRight, Search, Sparkles, SquarePen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DesignProject } from "@/lib/open-design/project";
import { StudioHistoryList } from "./studio-history-list";

const NAV_ROW = "h-9 w-full justify-start gap-3 rounded-lg px-3 text-sm font-normal text-foreground";
const NAV_ICON = "h-[18px] w-[18px] shrink-0 text-muted-foreground";

export type StudioHistoryNavProps = {
  projects: DesignProject[];
  selectedID: string | null;
  locked: boolean;
  canCreate: boolean;
  /** Có bản nháp để xem: bật hàng "Kết quả". */
  resultAvailable: boolean;
  /** Panel kết quả đang mở. */
  resultOpen: boolean;
  onNew: () => void;
  onSkills: () => void;
  onResult: () => void;
  onSelect: (project: DesignProject) => void;
  onDelete: () => void;
};

/**
 * Phần thân dùng chung cho panel lịch sử (desktop) và ngăn trượt (mobile): các hàng điều hướng (Hội thoại mới, Tìm hội
 * thoại, Skills, Kết quả) rồi danh sách "Gần đây". "Tìm hội thoại" mở ô tìm ngay tại hàng đó và lọc danh sách.
 */
export function StudioHistoryNav({
  projects,
  selectedID,
  locked,
  canCreate,
  resultAvailable,
  resultOpen,
  onNew,
  onSkills,
  onResult,
  onSelect,
  onDelete,
}: StudioHistoryNavProps) {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const searchRow = useRef<HTMLButtonElement>(null);
  const q = query.trim().toLocaleLowerCase();
  const shown = q ? projects.filter((p) => p.title.toLocaleLowerCase().includes(q)) : projects;
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    // Trả tiêu điểm về hàng vừa thay bằng ô tìm, để người dùng bàn phím không bị rơi ra ngoài.
    requestAnimationFrame(() => searchRow.current?.focus());
  };
  return (
    <>
      <nav aria-label="Điều hướng AI Studio" className="space-y-0.5 px-2">
        <Button variant="ghost" className={NAV_ROW} disabled={locked || !canCreate} onClick={onNew}>
          <SquarePen className={NAV_ICON} />
          Hội thoại mới
        </Button>
        {searching ? (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              aria-label="Tìm hội thoại"
              placeholder="Tìm hội thoại"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && closeSearch()}
              onBlur={() => !query && setSearching(false)}
              className="h-9 rounded-lg pl-10 text-sm"
            />
          </div>
        ) : (
          <Button ref={searchRow} variant="ghost" className={NAV_ROW} onClick={() => setSearching(true)}>
            <Search className={NAV_ICON} />
            Tìm hội thoại
          </Button>
        )}
        <Button variant="ghost" className={NAV_ROW} disabled={locked} onClick={onSkills}>
          <Sparkles className={NAV_ICON} />
          Skills
        </Button>
        <Button
          variant="ghost"
          className={NAV_ROW}
          disabled={!resultAvailable}
          aria-pressed={resultOpen}
          onClick={onResult}
        >
          <PanelRight className={NAV_ICON} />
          Kết quả
        </Button>
      </nav>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <p className="px-3 py-1.5 text-xs text-muted-foreground">Gần đây</p>
        <StudioHistoryList projects={shown} selectedID={selectedID} locked={locked} onSelect={onSelect} onDelete={onDelete} />
        {q && shown.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">Không có hội thoại nào khớp.</p>}
      </div>
    </>
  );
}
