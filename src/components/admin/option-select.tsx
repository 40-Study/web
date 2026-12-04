"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface OptionSelectItem {
  value: string;
  label: string;
  disabled?: boolean;
}

interface OptionSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly OptionSelectItem[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "data-testid"?: string;
}

// Radix không cho SelectItem có value rỗng; lọc kiểu "Tất cả" vẫn dùng value "" ở chỗ gọi nên đổi qua lại ở đây.
const EMPTY_SENTINEL = "__empty__";

/** Select dạng danh sách lựa chọn phẳng (value/label) dựng trên primitive shadcn Select. */
export function OptionSelect({
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  id,
  name,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
  "data-testid": testId,
}: OptionSelectProps) {
  const hasEmptyOption = options.some((option) => option.value === "");
  const radixValue = value === "" ? (hasEmptyOption ? EMPTY_SENTINEL : "") : value;

  return (
    <Select
      value={radixValue}
      onValueChange={(next) => onValueChange(next === EMPTY_SENTINEL ? "" : next)}
      disabled={disabled}
      name={name}
    >
      <SelectTrigger
        id={id}
        className={cn(className)}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        data-testid={testId}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={option.value || EMPTY_SENTINEL}
            value={option.value === "" ? EMPTY_SENTINEL : option.value}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
