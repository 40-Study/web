import { Camera, CheckCircle2, Gauge, MonitorCheck, RotateCcw } from "lucide-react";
import type { SessionAnalyticsKpis } from "@/types/study-session-analytics";

const percent = (value: number) => `${Math.round(value)}%`;

/** Dải KPI đầu báo cáo: tập trung, ở màn hình, ánh nhìn, quiz và mức tập trung lại sau quiz. */
export function SessionKpiStrip({ kpis, cameraOff }: { kpis: SessionAnalyticsKpis; cameraOff: boolean }) {
  const noGaze = cameraOff || kpis.gaze_aligned_pct === null;
  const items = [
    {
      key: "focus",
      label: "Điểm tập trung",
      value: `${Math.round(kpis.focus_score)}/100`,
      hint: "Trung bình cả buổi",
      icon: Gauge,
    },
    {
      key: "on-tab",
      label: "Thời gian ở màn hình",
      value: percent(kpis.on_tab_pct),
      hint: "Tab học đang mở",
      icon: MonitorCheck,
    },
    {
      key: "gaze",
      label: "Ánh nhìn khớp màn hình",
      value: noGaze ? "Không bật camera" : percent(kpis.gaze_aligned_pct as number),
      hint: noGaze ? "Không đánh giá ánh nhìn" : "Theo góc chuẩn đã hiệu chuẩn",
      icon: Camera,
    },
    {
      key: "quiz",
      label: "Quiz đúng",
      value: kpis.quiz_total > 0 ? `${kpis.quiz_correct}/${kpis.quiz_total}` : "—",
      hint: kpis.quiz_total > 0 ? "Câu hỏi kiểm tra trong buổi" : "Chưa có câu hỏi kiểm tra",
      icon: CheckCircle2,
    },
    {
      key: "recovery",
      label: "Tập trung lại sau quiz",
      value: kpis.recovery_rate === null ? "—" : percent(kpis.recovery_rate),
      hint: kpis.recovery_rate === null ? "Chưa đủ dữ liệu sau quiz" : "Điểm tập trung 2 phút sau quiz",
      icon: RotateCcw,
    },
  ];
  return (
    <ul aria-label="Chỉ số tập trung chính" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {items.map(({ key, label, value, hint, icon: Icon }) => (
        <li
          key={key}
          data-testid={`kpi-${key}`}
          className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
            <span>{label}</span>
            <Icon size={16} aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-semibold tabular-nums">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </li>
      ))}
    </ul>
  );
}
