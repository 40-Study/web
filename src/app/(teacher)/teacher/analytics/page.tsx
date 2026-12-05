"use client";

import { useState } from "react";
import { PageHeader } from "@/components/common/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LiveSessionSection } from "./live-session-section";
import { OverviewSection } from "./overview-section";
import { QuizAnalyticsSection } from "./quiz-analytics-section";
import { RewindHeatmapSection } from "./rewind-heatmap-section";

type AnalyticsView = "overview" | "live" | "quiz" | "video";

const VIEWS: { id: AnalyticsView; label: string; description: string }[] = [
  { id: "overview", label: "Tổng quan", description: "Học viên, điểm danh, bài tập, bài kiểm tra, doanh thu và bài học nổi bật của bạn." },
  { id: "live", label: "Buổi học trực tiếp", description: "Chọn một buổi học trực tiếp của bạn để xem phân tích chi tiết." },
  { id: "quiz", label: "Bài kiểm tra", description: "Câu sai nhiều nhất, tỷ lệ đúng lần đầu và thời gian suy nghĩ theo từng câu." },
  { id: "video", label: "Video bài học", description: "Những đoạn video học viên tua lại nhiều." },
];

export default function TeacherAnalyticsPage() {
  const [view, setView] = useState<AnalyticsView>("overview");

  return (
    <div className="space-y-6">
      {/* B-07: đã gỡ nút "Tải báo cáo PDF" — backend không có API/thư viện sinh PDF (xem certificate.service.ts),
          nút không làm gì là nút chết. Thêm lại khi có báo cáo thật. */}
      <PageHeader title="Thống kê" description={VIEWS.find((v) => v.id === view)?.description} className="mb-0" />

      {/* Tổng quan mở đầu; ba góc nhìn chi tiết (G9) chỉ gắn, và chỉ tải dữ liệu, khi được chọn. */}
      <Tabs value={view} onValueChange={(v) => setView(v as AnalyticsView)}>
        <TabsList aria-label="Loại thống kê" className="h-auto w-full flex-wrap justify-start gap-2 rounded-none border-b bg-transparent p-0 pb-2 dark:border-gray-800">
          {VIEWS.map((v) => (
            <TabsTrigger
              key={v.id}
              value={v.id}
              className="rounded-md px-3 py-1.5 data-[state=active]:bg-primary-600 data-[state=active]:text-white data-[state=active]:shadow-none"
            >
              {v.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {view === "overview" && <OverviewSection />}
      {view === "live" && <LiveSessionSection />}
      {view === "quiz" && <QuizAnalyticsSection />}
      {view === "video" && <RewindHeatmapSection />}
    </div>
  );
}
