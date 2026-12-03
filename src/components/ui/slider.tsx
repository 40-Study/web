"use client";

import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

type SliderProps = Omit<React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>, "aria-label"> & {
  /** Một tên cho mọi thumb, hoặc mảng tên theo thứ tự thumb (slider khoảng: ["Giá tối thiểu", "Giá tối đa"]). */
  "aria-label"?: string | string[];
};

/**
 * shadcn Slider. Radix đặt role=slider trên Thumb nên `aria-label`/`aria-labelledby` của Root (không có tác dụng
 * trên phần tử không có role) được chuyển xuống từng Thumb để thanh trượt có tên truy cập.
 */
const Slider = React.forwardRef<React.ElementRef<typeof SliderPrimitive.Root>, SliderProps>(
  ({ className, "aria-label": ariaLabel, "aria-labelledby": ariaLabelledby, ...props }, ref) => {
    const thumbCount = (props.value ?? props.defaultValue ?? [0]).length;
    return (
      <SliderPrimitive.Root
        ref={ref}
        className={cn("relative flex w-full touch-none select-none items-center", className)}
        {...props}
      >
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20">
          <SliderPrimitive.Range className="absolute h-full bg-primary" />
        </SliderPrimitive.Track>
        {Array.from({ length: thumbCount }, (_, index) => (
          <SliderPrimitive.Thumb
            key={index}
            aria-label={Array.isArray(ariaLabel) ? ariaLabel[index] : ariaLabel}
            aria-labelledby={ariaLabelledby}
            className="block h-5 w-5 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
          />
        ))}
      </SliderPrimitive.Root>
    );
  }
);
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
