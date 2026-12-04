"use client";

import { FileText, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChildAiReport } from "@/hooks/queries/use-parent-dashboard";
import { isFeatureUnavailableError } from "@/services/analytics.service";
import type { ChildAiReportItem, InsightPeriod } from "@/services/parent-dashboard.service";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { ChildSectionError } from "./child-section-error";
import { RISK_META, reportSourceText } from "./child-analytics-format";
import { Badge } from "@/components/ui/badge";

const ITEMS: { key: "attendance" | "attitude" | "focus" | "progress_vs_goal"; label: string }[] = [
  { key: "attendance", label: "Chuyên cần" },
  { key: "attitude", label: "Thái độ học" },
  { key: "focus", label: "Mức tập trung" },
  { key: "progress_vs_goal", label: "Tiến độ so với mục tiêu" },
];

function ReportItem({ label, item }: { label: string; item: ChildAiReportItem }) {
  return (
    <div className="rounded-md bg-muted/50 p-3 dark:bg-gray-900">
      <p className="text-xs font-medium text-muted-foreground dark:text-gray-400">
        {label}
        {item.value !== null && <span className="ml-1 text-foreground/85 dark:text-gray-200">· {item.value}</span>}
      </p>
      <p className="mt-1 text-sm text-foreground dark:text-gray-200">{item.text}</p>
    </div>
  );
}

/**
 * G6: thẻ "Báo cáo nhận xét" (contract C1 `GET /parent/children/:id/ai-report`). Mục này KHÔNG được ẩn khi chưa có dữ
 * liệu (chính sách AI giữ nguyên): route chưa có/tạm tắt thì vẫn hiện thẻ kèm câu "chưa có báo cáo". Nguồn
 * `source` luôn được ghi ra bằng lời dễ hiểu để phụ huynh biết báo cáo được tổng hợp tự động.
 */
export function ChildAiReportCard({ childId, period }: { childId: string; period: InsightPeriod }) {
  const { data, isLoading, isError, error, refetch } = useChildAiReport(childId, period);

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="flex justify-center py-6">
        <Loader2 className="h-6 w-6 animate-spin" aria-label="Đang tải" />
      </div>
    );
  } else if (isError && !data && isFeatureUnavailableError(error)) {
    body = (
      <p className="py-4 text-center text-sm text-muted-foreground dark:text-gray-400">
        Chưa có báo cáo nhận xét cho kỳ này. Báo cáo được tạo khi con có đủ dữ liệu học tập.
      </p>
    );
  } else if (isError && !data) {
    body = <ChildSectionError label="báo cáo nhận xét" onRetry={() => refetch()} />;
  } else if (data) {
    const risk = RISK_META[data.risk_level];
    body = (
      <div className="space-y-3">
        {/* Refetch nền lỗi mà còn báo cáo cũ: giữ báo cáo + báo "Thử lại" (Q10 #148 H1). */}
        {isError && <StaleDataNotice resourceLabel="báo cáo nhận xét" onRetry={() => refetch()} />}
        {risk && (
          <Badge className={cn("inline-block rounded-full px-2.5 py-0.5 text-xs font-medium", risk.className)}>
            {risk.label}
          </Badge>
        )}
        <p className="text-sm text-foreground dark:text-gray-200">{data.summary}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {ITEMS.map(({ key, label }) => (
            <ReportItem key={key} label={label} item={data[key]} />
          ))}
        </div>
        <p className="text-xs text-muted-foreground dark:text-gray-400" data-testid="ai-report-source">
          {reportSourceText(data.source)} Cập nhật {formatVnDateTime(data.generated_at)}.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="child-ai-report-heading"
      className="rounded-lg border border-border/70 p-3 dark:border-gray-800"
    >
      <h2
        id="child-ai-report-heading"
        className="flex items-center gap-2 text-base font-semibold text-foreground dark:text-gray-100"
      >
        <FileText className="h-4 w-4" aria-hidden />
        Báo cáo nhận xét
      </h2>
      <div className="mt-3">{body}</div>
    </section>
  );
}
