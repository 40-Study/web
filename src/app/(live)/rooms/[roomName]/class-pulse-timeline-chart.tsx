"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { TimelinePoint } from "@/lib/class-pulse-timeline";

const config = { focusedPct: { label: "Tập trung", color: "hsl(var(--chart-2))" } } satisfies ChartConfig;
const AXIS_TICK = { fontSize: 11 };

/** Đường diện tích: tỉ lệ cả lớp đang tập trung ở từng ô 30 giây. Trục dọc cố định 0-100%. */
export function ClassPulseTimelineChart({ points }: { points: readonly TimelinePoint[] }) {
  return (
    <ChartContainer config={config} className="aspect-auto h-36 w-full">
      <AreaChart data={[...points]} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} minTickGap={28} />
        <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => `${v}%`} tick={AXIS_TICK} axisLine={false} tickLine={false} width={36} />
        <ChartTooltip content={<ChartTooltipContent labelFormatter={(label) => `Phút ${label}`} valueFormatter={(value) => `${value}% tập trung`} />} />
        <Area type="monotone" dataKey="focusedPct" stroke="var(--color-focusedPct)" fill="var(--color-focusedPct)" fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}
