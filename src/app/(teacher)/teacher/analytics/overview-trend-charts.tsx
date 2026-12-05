"use client";

import { Bar, BarChart, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { CircleDollarSign, GraduationCap, ListChecks } from "lucide-react";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type {
  TeacherOverviewEnrollmentMonth,
  TeacherOverviewQuizScores,
  TeacherOverviewRevenueMonth,
} from "@/services/teacher-analytics-overview.service";
import { OverviewChartCard } from "./overview-chart-card";
import { formatCompactVnd, formatRate, formatVnd, monthShort } from "./overview-format";

const enrollmentConfig = {
  new_students: { label: "Học viên mới", color: "hsl(var(--chart-2))" },
  cumulative: { label: "Tổng học viên", color: "hsl(var(--chart-1))" },
} satisfies ChartConfig;

/** Học viên mới theo tháng (cột) và tổng luỹ kế (đường). Rỗng khi giảng viên chưa có học viên nào. */
export function EnrollmentChart({ data }: { data: TeacherOverviewEnrollmentMonth[] }) {
  const isEmpty = data.every((m) => m.cumulative === 0);
  return (
    <OverviewChartCard
      title="Học viên theo thời gian"
      description="Học viên mới mỗi tháng và tổng số học viên đang học các lớp, khoá của bạn."
      icon={GraduationCap}
      isEmpty={isEmpty}
      emptyTitle="Chưa có học viên"
      emptyDescription="Biểu đồ xuất hiện khi có học viên vào lớp hoặc ghi danh khoá học của bạn."
    >
      <ChartContainer config={enrollmentConfig} className="h-64 w-full aspect-auto">
        <ComposedChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tickFormatter={(m: string) => monthShort(m)} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={(l) => monthShort(String(l), true)} />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="new_students" fill="var(--color-new_students)" radius={[4, 4, 0, 0]} />
          <Line dataKey="cumulative" type="monotone" stroke="var(--color-cumulative)" strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </ChartContainer>
    </OverviewChartCard>
  );
}

const quizConfig = { count: { label: "Lượt làm bài", color: "hsl(var(--chart-4))" } } satisfies ChartConfig;

/** Phân bố điểm các lượt làm quiz của giảng viên theo 5 khoảng 20%. Rỗng khi chưa có lượt nộp nào. */
export function QuizScoreChart({ data }: { data: TeacherOverviewQuizScores }) {
  return (
    <OverviewChartCard
      title="Phân bố điểm bài kiểm tra"
      description={
        data.attempts > 0
          ? `${data.attempts} lượt làm chính thức, điểm trung bình ${Math.round(data.average_percent ?? 0)}%, tỉ lệ đạt ${formatRate(data.pass_rate)}.`
          : "Số lượt làm bài chính thức theo khoảng điểm (%), trong khoảng đã chọn."
      }
      icon={ListChecks}
      isEmpty={data.attempts === 0}
      emptyTitle="Chưa có lượt làm bài kiểm tra"
      emptyDescription="Khi học viên nộp bài kiểm tra chính thức của bạn trong khoảng này, phân bố điểm sẽ hiện ở đây."
    >
      <ChartContainer config={quizConfig} className="h-64 w-full aspect-auto">
        <BarChart data={data.buckets} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickFormatter={(l: string) => `${l}%`} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(l) => `Điểm ${l}%`} />} />
          <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>
    </OverviewChartCard>
  );
}

const revenueConfig = { net: { label: "Thực nhận", color: "hsl(var(--chart-3))" } } satisfies ChartConfig;

/** Doanh thu thực nhận (sau phí sàn) theo tháng từ đơn khoá học đã thanh toán. Rỗng khi cả khoảng không có đơn nào. */
export function RevenueChart({ data }: { data: TeacherOverviewRevenueMonth[] }) {
  const isEmpty = data.every((m) => m.orders === 0);
  return (
    <OverviewChartCard
      title="Doanh thu"
      description="Tiền thực nhận mỗi tháng từ khoá học đã bán, sau phí nền tảng (không tính đơn hoàn tiền)."
      icon={CircleDollarSign}
      isEmpty={isEmpty}
      emptyTitle="Chưa có doanh thu"
      emptyDescription="Doanh thu hiện khi có đơn mua khoá học của bạn được thanh toán trong khoảng này."
    >
      <ChartContainer config={revenueConfig} className="h-64 w-full aspect-auto">
        <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tickFormatter={(m: string) => monthShort(m)} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={formatCompactVnd} />
          <ChartTooltip
            cursor={false}
            content={<ChartTooltipContent labelFormatter={(l) => monthShort(String(l), true)} valueFormatter={(v) => formatVnd(Number(v))} />}
          />
          <Bar dataKey="net" fill="var(--color-net)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>
    </OverviewChartCard>
  );
}
