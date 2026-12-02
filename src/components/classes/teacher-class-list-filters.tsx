"use client";

import { useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CLASS_STATUS_TABS, type ClassListFilters, type ClassStatusTab } from "@/lib/teacher-class-grouping";
import { cn } from "@/lib/utils";

export interface FilterOption {
  value: string;
  label: string;
}

interface TeacherClassListFiltersProps {
  value: ClassListFilters;
  onChange: (next: Partial<ClassListFilters>) => void;
  counts: Record<ClassStatusTab, number>;
  courseOptions: FilterOption[];
  sourceOptions: FilterOption[];
}

/**
 * Tìm + tab trạng thái + lọc khoá/nguồn của danh sách lớp. Tab trạng thái là chip cuộn ngang ở mobile; lọc khoá/nguồn
 * nằm cạnh ô tìm từ `sm`, còn ở mobile gom vào nút "Lọc" mở hộp thoại cho đỡ chật.
 */
export function TeacherClassListFilters({ value, onChange, counts, courseOptions, sourceOptions }: TeacherClassListFiltersProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const activeExtra = (value.courseId !== "all" ? 1 : 0) + (value.source !== "all" ? 1 : 0);

  const selects = (
    <>
      {courseOptions.length > 1 && (
        <Select value={value.courseId} onValueChange={(courseId) => onChange({ courseId })}>
          <SelectTrigger aria-label="Lọc theo khoá học" className="w-full sm:w-[200px]">
            <SelectValue placeholder="Tất cả khoá học" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả khoá học</SelectItem>
            {courseOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {sourceOptions.length > 1 && (
        <Select value={value.source} onValueChange={(source) => onChange({ source })}>
          <SelectTrigger aria-label="Lọc theo nguồn lớp" className="w-full sm:w-[180px]">
            <SelectValue placeholder="Tất cả nguồn" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả nguồn</SelectItem>
            {sourceOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </>
  );
  const hasSelects = courseOptions.length > 1 || sourceOptions.length > 1;

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={value.query}
            onChange={(e) => onChange({ query: e.target.value })}
            placeholder="Tìm lớp…"
            aria-label="Tìm lớp theo tên"
            className="pl-9"
          />
        </div>
        {hasSelects && <div className="hidden gap-2 sm:flex">{selects}</div>}
        {hasSelects && (
          <Button type="button" variant="outline" className="min-h-[44px] gap-1 sm:hidden" onClick={() => setSheetOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Lọc{activeExtra > 0 ? ` (${activeExtra})` : ""}
          </Button>
        )}
      </div>

      <div role="group" aria-label="Trạng thái lớp" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {CLASS_STATUS_TABS.map((tab) => {
          const active = value.tab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ tab: tab.value })}
              className={cn(
                "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors sm:min-h-[36px]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted/50",
                !active && counts[tab.value] === 0 && "text-muted-foreground",
              )}
            >
              {tab.label}
              <span className={cn("tabular-nums", active ? "opacity-90" : "text-muted-foreground")}>{counts[tab.value]}</span>
            </button>
          );
        })}
      </div>

      <Dialog open={sheetOpen} onOpenChange={setSheetOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Lọc lớp</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">{selects}</div>
          <DialogFooter>
            <Button type="button" onClick={() => setSheetOpen(false)} className="w-full">Xong</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
