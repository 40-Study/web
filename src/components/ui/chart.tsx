"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "@/lib/utils";

/**
 * Biểu đồ theo mẫu shadcn/ui `chart` (recharts): `ChartContainer` đặt biến màu `--color-<key>` từ `config`, nên series
 * dùng `fill="var(--color-<key>)"`; màu mặc định lấy từ token `--chart-N` trong globals.css (sáng/tối).
 */
export type ChartConfig = Record<string, { label?: React.ReactNode; color?: string }>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

function useChart() {
  const ctx = React.useContext(ChartContext);
  if (!ctx) throw new Error("useChart phải nằm trong <ChartContainer />");
  return ctx;
}

const ChartContainer = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<"div"> & {
    config: ChartConfig;
    children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
  }
>(({ className, children, config, style, ...props }, ref) => {
  const colorVars = Object.fromEntries(
    Object.entries(config)
      .filter(([, item]) => item.color)
      .map(([key, item]) => [`--color-${key}`, item.color])
  );
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        ref={ref}
        data-chart
        style={{ ...colorVars, ...style } as React.CSSProperties}
        className={cn(
          "flex aspect-video justify-center text-xs",
          "[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground",
          "[&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/60",
          "[&_.recharts-curve.recharts-tooltip-cursor]:stroke-border",
          "[&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/60",
          "[&_.recharts-layer]:outline-none [&_.recharts-surface]:outline-none",
          className
        )}
        {...props}
      >
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
});
ChartContainer.displayName = "ChartContainer";

const ChartTooltip = RechartsPrimitive.Tooltip;
const ChartLegend = RechartsPrimitive.Legend;

interface TooltipEntry {
  dataKey?: string | number;
  name?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

interface ChartTooltipContentProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: React.ReactNode;
  className?: string;
  /** Đổi nhãn tiêu đề (vd "2026-09" -> "Tháng 9/2026"). */
  labelFormatter?: (label: React.ReactNode, payload: TooltipEntry[]) => React.ReactNode;
  valueFormatter?: (value: number | string, key: string) => React.ReactNode;
  hideLabel?: boolean;
}

function ChartTooltipContent({ active, payload, label, className, labelFormatter, valueFormatter, hideLabel }: ChartTooltipContentProps) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  const title = labelFormatter ? labelFormatter(label, payload) : label;
  return (
    <div className={cn("grid min-w-[8rem] gap-1.5 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-xl", className)}>
      {!hideLabel && title ? <div className="font-medium">{title}</div> : null}
      <div className="grid gap-1">
        {payload.map((item) => {
          const key = String(item.dataKey ?? item.name ?? "");
          const cfg = config[key];
          const color = item.color ?? cfg?.color;
          return (
            <div key={key} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: color }} aria-hidden="true" />
              <span className="text-muted-foreground">{cfg?.label ?? item.name}</span>
              <span className="ml-auto pl-3 font-mono font-medium tabular-nums text-foreground">
                {valueFormatter && item.value !== undefined ? valueFormatter(item.value, key) : (item.value ?? 0).toLocaleString("vi-VN")}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface LegendEntry {
  dataKey?: string | number;
  value?: string;
  color?: string;
}

function ChartLegendContent({ payload, className }: { payload?: LegendEntry[]; className?: string }) {
  const { config } = useChart();
  if (!payload?.length) return null;
  return (
    <div className={cn("flex flex-wrap items-center justify-center gap-4 pt-2", className)}>
      {payload.map((item) => {
        const key = String(item.dataKey ?? item.value ?? "");
        return (
          <div key={key} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} aria-hidden="true" />
            {config[key]?.label ?? item.value}
          </div>
        );
      })}
    </div>
  );
}

export { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, useChart };
