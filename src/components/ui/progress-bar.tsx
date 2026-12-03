"use client";

import { cn } from "@/lib/utils";
import { Progress } from "./progress";

interface ProgressBarProps {
  value: number;
  variant?: "default" | "xp" | "streak" | "course" | "level";
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
  className?: string;
}

const variants = {
  default: "bg-primary-600 dark:bg-primary-400",
  xp: "bg-green-500 dark:bg-green-400",
  streak: "bg-orange-500 dark:bg-orange-400",
  course: "bg-primary-600 dark:bg-primary-400",
  level: "bg-primary-600 dark:bg-primary-400",
};

const sizes = {
  sm: "h-1.5",
  md: "h-2.5",
  lg: "h-4",
};

/** Thanh tiến độ có màu theo ngữ cảnh (XP, streak, khoá học), dựng trên Progress của shadcn/ui. */
export function ProgressBar({
  value,
  variant = "default",
  size = "md",
  showLabel = false,
  className,
}: ProgressBarProps) {
  const clampedValue = Math.min(100, Math.max(0, value));

  return (
    <div className={cn("w-full", className)}>
      <Progress
        value={clampedValue}
        className={cn("bg-muted-foreground/20", sizes[size])}
        indicatorClassName={cn(variants[variant], "duration-500 ease-out")}
      />
      {showLabel && (
        <span className="text-xs text-muted-foreground mt-1">
          {Math.round(clampedValue)}%
        </span>
      )}
    </div>
  );
}
