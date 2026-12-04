"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { CourseSearchResult } from "@/types/course";

interface CourseSearchProps {
  onSearch?: (query: string) => void;
  suggestions?: CourseSearchResult[];
  /**
   * Từ khoá mà `suggestions` được tải cho. Gợi ý tải theo từ khoá đã debounce nên chậm hơn ô nhập; khi khác nội
   * dung ô nhập, gợi ý còn là của từ khoá cũ và bị ẩn tới khi gợi ý mới về. Bỏ trống = không kiểm.
   */
  suggestionsQuery?: string;
  className?: string;
  placeholder?: string;
  isLoading?: boolean;
}

// Mặc định phải là hằng ổn định: `= []` trong tham số tạo mảng mới mỗi lần render, làm effect lọc
// gợi ý (phụ thuộc `suggestions`) chạy lại và setState liên tục -> render vô hạn khi không truyền.
const NO_SUGGESTIONS: CourseSearchResult[] = [];

export function CourseSearch({
  onSearch,
  suggestions = NO_SUGGESTIONS,
  suggestionsQuery,
  className,
  placeholder = "Tìm trong danh sách…",
  isLoading = false,
}: CourseSearchProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // URL là nguồn sự thật cho từ khoá: điền sẵn khi tải trang và cập nhật khi back/forward.
  const urlQuery = searchParams.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const lastNotifiedRef = useRef(urlQuery);
  const queryRef = useRef(query);
  queryRef.current = query;

  // Đồng bộ khi URL đổi (back/forward, link tìm kiếm ở header). Chỉ chạy khi `q` trên URL đổi,
  // nên không ghi đè thứ người dùng đang gõ dở.
  useEffect(() => {
    // Q6 #133 R2: gõ 1 ký tự (< 2 = coi như rỗng) làm trang cha bỏ `?q=` khỏi URL; URL rỗng đó là do CHÍNH ô này báo ra
    // (lần báo gần nhất cũng là rỗng), không phải điều hướng ngoài, nên không được xoá ký tự người dùng đang gõ.
    // #134 L-8: chỉ đúng với từ khoá < 2 ký tự. Từ khoá >= 2 ký tự chưa kịp báo (debounce 300ms) mà URL về rỗng là điều
    // hướng ngoài (Back rồi Forward trong 300ms): phải xoá ô, không thì debounce báo lại từ khoá cũ.
    if (urlQuery === "" && lastNotifiedRef.current === "" && queryRef.current.length < 2) return;
    setQuery(urlQuery);
  }, [urlQuery]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  // Gợi ý chỉ mở khi người dùng tương tác (gõ/focus). Từ khoá điền sẵn từ `?q=` không được tự mở dropdown
  // đè lên hero khi tải trang (QA3 Q18). Gửi form / chọn gợi ý / xoá từ khoá đóng và khoá lại tới lần gõ tiếp.
  const [suggestionsArmed, setSuggestionsArmed] = useState(false);
  const [filteredSuggestions, setFilteredSuggestions] = useState<CourseSearchResult[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Gợi ý do backend tìm (không phân biệt dấu/hoa thường) nên KHÔNG lọc lại ở client: lọc nhạy dấu bằng
  // `toLowerCase().includes` làm "dai so" mất gợi ý "Đại số" mà backend đã trả đúng.
  useEffect(() => {
    if (query.length >= 2) {
      const isStale = suggestionsQuery !== undefined && suggestionsQuery !== query;
      setFilteredSuggestions(isStale ? [] : suggestions.slice(0, 5));
      setShowSuggestions(suggestionsArmed);
    } else {
      setFilteredSuggestions([]);
      setShowSuggestions(false);
    }
  }, [query, suggestions, suggestionsQuery, suggestionsArmed]);

  // Báo từ khoá cho trang cha sau 300ms. Khoá theo `query` (onSearch lấy qua ref) để một lần
  // render lại của cha không kích hoạt lại và không reset "Tải thêm". Từ khoá < 2 ký tự coi như
  // rỗng: nếu không, xoá ô/xoá từ khoá sẽ để lại kết quả đã lọc cũ.
  useEffect(() => {
    const effective = query.length >= 2 ? query : "";
    if (effective === lastNotifiedRef.current) return;
    const timer = setTimeout(() => {
      lastNotifiedRef.current = effective;
      onSearchRef.current?.(effective);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = (course: CourseSearchResult) => {
    setQuery("");
    setSuggestionsArmed(false);
    setShowSuggestions(false);
    router.push(`/courses/${course.slug}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      setSuggestionsArmed(false);
      setShowSuggestions(false);
      router.push(`/courses?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const clearSearch = () => {
    setQuery("");
    // Bỏ luôn `q` trên URL, nếu không tải lại trang sẽ điền lại từ khoá cũ.
    if (urlQuery) router.replace("/courses");
    setSuggestionsArmed(false);
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  return (
    <Popover
      open={showSuggestions && (isLoading || filteredSuggestions.length > 0)}
      onOpenChange={(next) => !next && setShowSuggestions(false)}
    >
    <PopoverAnchor asChild>
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <form onSubmit={handleSubmit}>
        <div className="relative">
          {isLoading ? (
            <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
          ) : (
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          )}
          <Input
            ref={inputRef}
            aria-label="Tìm khoá học"
            type="text"
            placeholder={placeholder}
            className="h-11 pl-10 pr-11 text-base rounded-lg border-input bg-card hover:border-muted-foreground/60"
            value={query}
            onChange={(e) => {
              setSuggestionsArmed(true);
              setQuery(e.target.value);
            }}
            onFocus={() => {
              setSuggestionsArmed(true);
              if (query.length >= 2) setShowSuggestions(true);
            }}
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={clearSearch}
              aria-label="Xoá từ khoá tìm kiếm"
              className="absolute right-0 top-1/2 h-11 w-11 -translate-y-1/2 text-muted-foreground hover:bg-transparent hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </form>

    </div>
    </PopoverAnchor>

      {/* Autocomplete dropdown: tiêu điểm ở lại ô nhập; click vào chính khung tìm kiếm không đóng */}
      <PopoverContent
        align="start"
        sideOffset={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (containerRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
        className="w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-2xl bg-card p-0"
      >
        {isLoading ? (
          <div className="flex items-center justify-center p-4">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">Đang tìm kiếm...</span>
          </div>
        ) : (
          <>
            {filteredSuggestions.map((course) => (
              <Button
                key={course.id}
                type="button"
                variant="ghost"
                onClick={() => handleSelect(course)}
                className="h-auto w-full justify-start gap-3 whitespace-normal rounded-none px-4 py-3 text-left font-normal hover:bg-muted/50 active:scale-100"
              >
                <img
                  src={course.thumbnail}
                  alt={course.title}
                  width={48}
                  height={48}
                  className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-medium text-foreground line-clamp-1">{course.title}</p>
                  <p className="text-xs text-muted-foreground">{course.instructor}</p>
                </div>
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              onClick={handleSubmit}
              className="h-auto w-full justify-start whitespace-normal rounded-none border-t border-border px-4 py-3 text-left text-sm text-primary-600 hover:bg-primary-50 hover:text-primary-600 active:scale-100 dark:text-primary-400 dark:hover:bg-slate-800"
            >
              Xem tất cả kết quả cho &quot;{query}&quot;
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
