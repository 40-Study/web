"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { searchVietnamBanks } from "@/lib/vietnam-banks";

interface BankComboboxProps {
  /** Tên ngân hàng đang chọn (giá trị lưu xuống `bank_name`); chuỗi lạ đã lưu từ trước vẫn hiện nguyên văn. */
  value: string;
  onChange: (bankName: string) => void;
  id?: string;
  onBlur?: () => void;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Ô chọn ngân hàng có tìm kiếm (combobox): bấm để mở danh sách ngân hàng Việt Nam, gõ để lọc theo tên, mã hoặc tên đầy đủ
 * (không phân biệt dấu), mũi tên + Enter hoặc bấm chuột để chọn. Giá trị trả ra là tên gọi ngắn ("Vietcombank", "MB Bank").
 */
export function BankCombobox({ value, onChange, id, onBlur, disabled, ...aria }: BankComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);

  const results = useMemo(() => searchVietnamBanks(query), [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    optionRefs.current[activeIndex]?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex]);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setQuery("");
      const selected = searchVietnamBanks("").findIndex((bank) => bank.name === value);
      setActiveIndex(Math.max(selected, 0));
    } else {
      onBlur?.();
    }
  }

  function select(name: string) {
    onChange(name);
    handleOpenChange(false);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const bank = results[activeIndex];
      if (bank) select(bank.name);
    }
  }

  const activeId = results[activeIndex] ? `${listId}-opt-${activeIndex}` : undefined;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {/* ui-primitives-ignore: Select của shadcn không có ô tìm kiếm; combobox có lọc theo gõ nên tự dựng trên Popover, cần role=combobox/listbox/option */}
        <Button
          type="button"
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          disabled={disabled}
          className={cn("w-full justify-between font-normal", !value && "text-muted-foreground")}
          {...aria}
        >
          <span className="truncate">{value || "Chọn ngân hàng"}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 p-2">
        <Input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Tìm ngân hàng (tên, mã...)"
          aria-label="Tìm ngân hàng"
          role="searchbox"
          aria-controls={listId}
          aria-activedescendant={activeId}
        />
        {results.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">Không tìm thấy ngân hàng phù hợp.</p>
        ) : (
          // ui-primitives-ignore: Select của shadcn không có ô tìm kiếm; combobox lọc theo gõ tự dựng trên Popover nên cần role=combobox/listbox/option
          <ul id={listId} role="listbox" aria-label="Danh sách ngân hàng" className="mt-2 max-h-60 overflow-y-auto">
            {results.map((bank, index) => {
              const selected = bank.name === value;
              return (
                // ui-primitives-ignore: Select của shadcn không có ô tìm kiếm; combobox lọc theo gõ tự dựng trên Popover nên cần role=combobox/listbox/option
                <li
                  key={bank.name}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  id={`${listId}-opt-${index}`}
                  role="option"
                  aria-selected={selected}
                  onClick={() => select(bank.name)}
                  onMouseMove={() => setActiveIndex(index)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                    index === activeIndex && "bg-muted"
                  )}
                >
                  <Check className={cn("h-4 w-4 shrink-0", selected ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{bank.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{bank.fullName}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
