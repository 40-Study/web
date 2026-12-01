"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { DELIVERY_MODE_OPTIONS, type DeliveryMode } from "@/lib/course-delivery-mode";

/**
 * Nhóm radio "Hình thức học" của form tạo/sửa khoá: tự học (mua là học ngay) hoặc học theo lớp (chỉ bán khi có lớp mở).
 * Radio gốc trong `fieldset`: bàn phím (mũi tên đổi lựa chọn, Tab vào/ra nhóm) và trình đọc màn hình dùng hành vi của trình duyệt.
 */
export function CourseDeliveryModeField({ value, onChange }: { value: DeliveryMode; onChange: (mode: DeliveryMode) => void }) {
  const name = useId();
  return (
    <fieldset role="radiogroup" className="space-y-2">
      <legend className="mb-2 text-sm font-medium leading-none">Hình thức học</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {DELIVERY_MODE_OPTIONS.map((option) => {
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-primary-500",
                checked ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10" : "border-border hover:bg-muted/50"
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary-600"
              />
              <span className="text-muted-foreground">
                <span className="font-medium text-foreground">{option.label}</span> — {option.description}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
