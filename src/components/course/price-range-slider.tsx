"use client";

/**
 * PriceRangeSlider - dual-handle range slider for min/max price filtering
 * Dùng Slider của shadcn (hai thumb); `minStepsBetweenThumbs` giữ khoảng cách tối thiểu một bước giữa hai đầu.
 */

import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";

interface PriceRangeSliderProps {
  min: number;
  max: number;
  value: [number, number];
  onChange: (value: [number, number]) => void;
  step?: number;
  className?: string;
}

/**
 * Format a price value as VND (abbreviated). Triệu: "2tr" khi tròn, dấu phẩy thập phân kiểu Việt khi lẻ ("1,5tr"),
 * không dùng "2.0tr" (QA6 S6-10).
 */
export function formatPrice(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}tr`;
  }
  if (value >= 1_000) return `${Math.round(value / 1_000)}k`;
  return value === 0 ? "Miễn phí" : `${value}`;
}

export function PriceRangeSlider({
  min,
  max,
  value,
  onChange,
  step = 50000,
  className,
}: PriceRangeSliderProps) {
  const [minVal, maxVal] = value;

  return (
    <div className={cn("space-y-3", className)}>
      {/* Price labels */}
      <div className="flex justify-between text-xs font-medium text-muted-foreground">
        <span>{formatPrice(minVal)}</span>
        <span>{formatPrice(maxVal)}</span>
      </div>

      <Slider
        min={min}
        max={max}
        step={step}
        minStepsBetweenThumbs={1}
        value={[minVal, maxVal]}
        onValueChange={([nextMin, nextMax]) => onChange([nextMin, nextMax])}
        thumbLabels={["Giá tối thiểu", "Giá tối đa"]}
      />

      {/* Min/max boundary labels */}
      <div className="flex justify-between text-[10px] text-muted-foreground">
        <span>{formatPrice(min)}</span>
        <span>{formatPrice(max)}</span>
      </div>
    </div>
  );
}
