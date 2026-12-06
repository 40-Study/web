"use client";

/**
 * GlobalSearch - Cmd+K / Ctrl+K search modal
 * Searches courses by keyword via courseService.searchCourses
 * Shows grouped results with keyboard navigation (arrows + enter)
 */

import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Search, BookOpen, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { courseService, type ApiCourse } from "@/services/course.service";

// ─── Types ────────────────────────────────────────────────────────────────────

interface SearchResult {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  type: "course";
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function courseToResult(course: ApiCourse): SearchResult {
  return {
    id: course.id,
    title: course.title,
    subtitle: course.instructor?.name ?? "Khoá học",
    href: `/courses/${course.slug ?? course.id}`,
    type: "course",
  };
}

// ─── Component ───────────────────────────────────────────────────────────────

export function GlobalSearch({
  leadingSlot,
  className,
  defaultOpen = false,
  onClose,
}: {
  /** Nội dung hiển thị bên trái trong pill (vd. nút Danh mục) — có sẵn ngăn cách với ô input. */
  leadingSlot?: ReactNode;
  className?: string;
  /** Mở sẵn khi vừa vẽ (khi được đặt trong hộp thoại tìm kiếm). */
  defaultOpen?: boolean;
  /** Gọi khi khung kết quả đóng (Esc, đóng, hoặc chọn một kết quả). */
  onClose?: () => void;
} = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Open / close ──────────────────────────────────────────────────────────

  const openModal = useCallback(() => {
    setOpen(true);
    setQuery("");
    setResults([]);
    setActiveIndex(-1);
  }, []);

  const closeModal = useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    setActiveIndex(-1);
    onClose?.();
  }, [onClose]);

  // ── Keyboard: Cmd+K / Ctrl+K to open ─────────────────────────────────────

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (open) {
          closeModal();
        } else {
          openModal();
        }
      }
      if (e.key === "Escape" && open) {
        closeModal();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, openModal, closeModal]);

  // ── Focus input when modal opens ─────────────────────────────────────────

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  // ── Debounced search ─────────────────────────────────────────────────────

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const courses = await courseService.searchCourses(query.trim(), 8);
        setResults(courses.map(courseToResult));
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  // ── Keyboard navigation inside results ───────────────────────────────────

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && results[activeIndex]) {
        navigateTo(results[activeIndex].href);
      } else if (query.trim()) {
        navigateTo(`/courses?q=${encodeURIComponent(query.trim())}`);
      }
    }
  }

  function navigateTo(href: string) {
    router.push(href);
    closeModal();
  }

  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <Popover open={open} onOpenChange={(next) => !next && closeModal()}>
    <PopoverAnchor asChild>
    <div ref={containerRef} className={cn("relative hidden md:block", className)}>
      {/* Search input - always visible, dạng pill bo tròn hoàn toàn kiểu F8.
          ui-primitives-ignore: khung chứa ô nhập (viền + hover là kiểu của ô, không phải nút) */}
      <div
        className={cn(
          "flex items-center gap-2 bg-muted/60 dark:bg-slate-800/70 border border-border rounded-full pl-2 pr-3 h-11 w-full transition-colors",
          open ? "ring-2 ring-primary border-transparent bg-background" : "hover:bg-muted dark:hover:bg-slate-800"
        )}
      >
        {leadingSlot}

        {leadingSlot && <span aria-hidden="true" className="w-px h-5 bg-border flex-shrink-0" />}

        {loading ? (
          <Loader2 className="w-4 h-4 text-muted-foreground animate-spin flex-shrink-0" />
        ) : (
          <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        )}
        <div className="min-w-0 flex-1">
        <Input
          ref={inputRef}
          type="text"
          value={query}
          onClick={() => !open && openModal()}
          onChange={(e) => {
            if (!open) openModal();
            setQuery(e.target.value);
            setActiveIndex(-1);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Tìm khoá học..."
          aria-label="Tìm khoá học"
          // Khung ngoài đã có vòng focus; tắt box-shadow focus-visible toàn cục của input để không hiện vòng thứ hai khi click.
          className="h-auto rounded-none border-none bg-transparent p-0 text-sm text-foreground shadow-none outline-none placeholder:text-muted-foreground hover:border-transparent focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-none"
        />
        </div>
        {open ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={closeModal}
            className="h-5 w-5 flex-shrink-0 rounded text-muted-foreground hover:bg-transparent hover:text-foreground"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </Button>
        ) : (
          <kbd
            className="hidden lg:inline-flex items-center h-5 text-[10px] leading-none text-muted-foreground dark:text-muted-foreground bg-muted border border-border rounded px-1.5 flex-shrink-0"
            title="Phím tắt mở tìm kiếm"
          >
            Ctrl K
          </kbd>
        )}
      </div>

    </div>
    </PopoverAnchor>

      {/* Dropdown results: focus ở lại ô nhập, click vào chính khung tìm kiếm không đóng */}
      <PopoverContent
        align="start"
        sideOffset={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (containerRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
        className="w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-2xl p-0"
      >
        <div>
          {/* Results list */}
          {results.length > 0 && (
            <div className="py-2 max-h-80 overflow-y-auto">
              <p className="px-4 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                Khoá học
              </p>
              {results.map((item, idx) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  onClick={() => navigateTo(item.href)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={cn(
                    "h-auto w-full justify-start gap-3 whitespace-normal rounded-none px-4 py-2.5 text-left font-normal active:scale-100",
                    idx === activeIndex ? "bg-primary-50 dark:bg-primary-900/30" : ""
                  )}
                >
                  <div className="w-8 h-8 rounded-lg bg-primary-50 dark:bg-primary-900/30 flex items-center justify-center flex-shrink-0">
                    <BookOpen className="w-4 h-4 text-primary-600 dark:text-primary-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                  </div>
                </Button>
              ))}
            </div>
          )}

          {/* Empty state */}
          {!loading && query.trim() && results.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Không tìm thấy kết quả cho &ldquo;{query}&rdquo;
            </div>
          )}

          {/* Footer hint */}
          <div className="flex items-center gap-4 px-4 py-2 border-t border-border text-[11px] text-muted-foreground">
            <span><kbd className="font-mono">↑↓</kbd> điều hướng</span>
            <span><kbd className="font-mono">↵</kbd> chọn</span>
            <span><kbd className="font-mono">Esc</kbd> đóng</span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
