"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { DELIVERY_MODE_OPTIONS, type DeliveryMode } from "@/lib/course-delivery-mode";
import { Label } from "@/components/ui/label";

/**
 * Nhóm radio "Hình thức học" của form tạo/sửa khoá: tự học (mua là học ngay) hoặc học theo lớp (chỉ bán khi có lớp mở).
 * RadioGroup (Radix): mũi tên đổi lựa chọn, Tab vào/ra nhóm; nhãn nhóm qua aria-labelledby.
 */
export function CourseDeliveryModeField({ value, onChange }: { value: DeliveryMode; onChange: (mode: DeliveryMode) => void }) {
  const id = useId();
  const legendId = `${id}-legend`;
  return (
    <div className="space-y-2">
      <p id={legendId} className="mb-2 text-sm font-medium leading-none">Hình thức học</p>
      <RadioGroup
        aria-labelledby={legendId}
        value={value}
        onValueChange={(next) => onChange(next as DeliveryMode)}
        className="grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {DELIVERY_MODE_OPTIONS.map((option) => {
          const checked = value === option.value;
          const itemId = `${id}-${option.value}`;
          return (
            <Label
              key={option.value}
              htmlFor={itemId}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/75",
                checked ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10" : "border-border hover:bg-muted/50"
              )}
            >
              <RadioGroupItem id={itemId} value={option.value} className="mt-0.5 shrink-0 focus-visible:ring-0" />
              <span className="text-muted-foreground">
                <span className="font-medium text-foreground">{option.label}</span> — {option.description}
              </span>
            </Label>
          );
        })}
      </RadioGroup>
    </div>
  );
}
