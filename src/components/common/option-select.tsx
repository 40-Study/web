"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface OptionSelectItem {
  /** `""` hợp lệ (vd. "Tất cả"): Radix không nhận value rỗng nên được ánh xạ qua giá trị riêng, ra ngoài vẫn là `""`. */
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

interface OptionSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: OptionSelectItem[];
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const EMPTY_VALUE = "__empty__";

/**
 * Ô chọn một giá trị từ danh sách phẳng (thay cho `<select><option/></select>`): bọc Select của shadcn và giữ hợp đồng
 * `value`/`onValueChange` bằng chuỗi như `<select>` cũ, kể cả lựa chọn rỗng. `value` không khớp mục nào thì hiện placeholder.
 */
export function OptionSelect({ value, onValueChange, options, placeholder, id, disabled, className, ...aria }: OptionSelectProps) {
  const hasEmptyOption = options.some((o) => o.value === "");
  const current = value === "" ? (hasEmptyOption ? EMPTY_VALUE : "") : value;
  return (
    <Select
      value={current}
      disabled={disabled}
      onValueChange={(next) => onValueChange(next === EMPTY_VALUE ? "" : next)}
    >
      <SelectTrigger id={id} className={className} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value || EMPTY_VALUE} value={o.value === "" ? EMPTY_VALUE : o.value} disabled={o.disabled}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
