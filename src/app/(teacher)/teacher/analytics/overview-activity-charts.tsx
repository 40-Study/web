"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { CalendarCheck, ClipboardCheck, PlayCircle } from "lucide-react";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type {
  TeacherOverviewAssignment,
  TeacherOverviewAttendanceClass,
  TeacherOverviewTopLesson,
} from "@/services/teacher-analytics-overview.service";
import { OverviewChartCard } from "./overview-chart-card";
import { formatRate, horizontalBarsHeight, truncateLabel } from "./overview-format";

const attendanceConfig = {
  present: { label: "Có mặt", color: "hsl(var(--chart-2))" },
  late: { label: "Đi trễ", color: "hsl(var(--chart-3))" },
  absent: { label: "Vắng", color: "hsl(var(--chart-5))" },
  excused: { label: "Có phép", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig;

/** Điểm danh theo lớp (cột ngang chồng) trong khoảng đang chọn. Rỗng khi chưa có buổi nào được điểm danh. */
export function AttendanceByClassChart({ data }: { data: TeacherOverviewAttendanceClass[] }) {
  return (
    <OverviewChartCard
      title="Điểm danh theo lớp"
      description="Số lượt có mặt, đi trễ, vắng và có phép của từng lớp (lớp có nhiều lượt nhất trước)."
      icon={CalendarCheck}
      isEmpty={data.length === 0}
      emptyTitle="Chưa có dữ liệu điểm danh"
      emptyDescription="Điểm danh các buổi học để xem tỉ lệ có mặt của từng lớp."
    >
      <ChartContainer config={attendanceConfig} className="w-full aspect-auto" style={{ height: horizontalBarsHeight(data.length) }}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 8 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="class_name" width={160} tickLine={false} axisLine={false} tickFormatter={(n: string) => truncateLabel(n)} />
          <ChartTooltip
            cursor={false}
            content={<ChartTooltipContent labelFormatter={(l) => String(l)} />}
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="present" stackId="a" fill="var(--color-present)" />
          <Bar dataKey="late" stackId="a" fill="var(--color-late)" />
          <Bar dataKey="absent" stackId="a" fill="var(--color-absent)" />
          <Bar dataKey="excused" stackId="a" fill="var(--color-excused)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ChartContainer>
    </OverviewChartCard>
  );
}

const assignmentConfig = {
  on_time: { label: "Nộp đúng hạn", color: "hsl(var(--chart-2))" },
  late: { label: "Nộp trễ", color: "hsl(var(--chart-3))" },
  missing: { label: "Chưa nộp", color: "hsl(var(--chart-5))" },
} satisfies ChartConfig;

/** Nộp bài của các bài tập mới nhất: đúng hạn / trễ / chưa nộp (học viên). Rỗng khi chưa có bài tập nào xuất bản. */
export function AssignmentSubmissionChart({ data, submissionRate, onTimeRate }: { data: TeacherOverviewAssignment[]; submissionRate: number | null; onTimeRate: number | null }) {
  return (
    <OverviewChartCard
      title="Nộp bài tập"
      description={
        data.length > 0
          ? `Tỉ lệ nộp ${formatRate(submissionRate)}, nộp đúng hạn ${formatRate(onTimeRate)} (lần nộp đầu của mỗi học viên, bài tạo trong khoảng đã chọn).`
          : "Học viên nộp đúng hạn, nộp trễ và chưa nộp ở các bài tập mới tạo trong khoảng đã chọn."
      }
      icon={ClipboardCheck}
      isEmpty={data.length === 0}
      emptyTitle="Chưa có bài tập đã xuất bản"
      emptyDescription="Không có bài tập xuất bản nào tạo trong khoảng đã chọn. Xuất bản bài tập cho lớp để theo dõi tỉ lệ nộp và nộp đúng hạn."
    >
      <ChartContainer config={assignmentConfig} className="w-full aspect-auto" style={{ height: horizontalBarsHeight(data.length) }}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 8 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="title" width={160} tickLine={false} axisLine={false} tickFormatter={(n: string) => truncateLabel(n)} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(l) => String(l)} />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="on_time" stackId="a" fill="var(--color-on_time)" />
          <Bar dataKey="late" stackId="a" fill="var(--color-late)" />
          <Bar dataKey="missing" stackId="a" fill="var(--color-missing)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ChartContainer>
    </OverviewChartCard>
  );
}

const lessonConfig = { viewers: { label: "Học viên đã xem", color: "hsl(var(--chart-1))" } } satisfies ChartConfig;

/** Bài học/video được học viên xem nhiều nhất. Rỗng khi chưa ai học bài nào của khoá. */
export function TopLessonsChart({ data }: { data: TeacherOverviewTopLesson[] }) {
  return (
    <OverviewChartCard
      title="Bài học được xem nhiều"
      description="Số học viên đã mở từng bài học trong các khoá của bạn, trong khoảng đã chọn."
      icon={PlayCircle}
      isEmpty={data.length === 0}
      emptyTitle="Chưa có lượt học"
      emptyDescription="Khi học viên bắt đầu học các bài của khoá, bài được xem nhiều nhất sẽ hiện ở đây."
    >
      <ChartContainer config={lessonConfig} className="w-full aspect-auto" style={{ height: horizontalBarsHeight(data.length) }}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 8 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="title" width={160} tickLine={false} axisLine={false} tickFormatter={(n: string) => truncateLabel(n)} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(l) => String(l)} />} />
          <Bar dataKey="viewers" fill="var(--color-viewers)" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ChartContainer>
    </OverviewChartCard>
  );
}
