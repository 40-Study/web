import { formatVnDate } from "@/lib/vn-datetime";
import type { ChildAiReport, InsightPeriod } from "@/services/parent-dashboard.service";

/** Nhãn trục của một mốc chuỗi: "dd/MM" theo giờ Việt Nam (máy CI chạy UTC vẫn ra cùng ngày). */
export function bucketLabel(bucketStart: string): string {
  const day = formatVnDate(bucketStart);
  return day === "—" ? day : day.slice(0, 5);
}

/** "87,5%" kiểu Việt; null = không có dữ liệu. */
export function formatPercentVi(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;
}

export const PERIOD_OPTIONS: { value: InsightPeriod; label: string }[] = [
  { value: "week", label: "7 ngày" },
  { value: "month", label: "30 ngày" },
];

/** Kỳ so sánh trong câu "so với ... trước". */
export const PERIOD_NOUN: Record<InsightPeriod, string> = { week: "tuần", month: "tháng" };

export const TREND_LABEL: Record<"up" | "down" | "flat", string> = {
  up: "Tăng",
  down: "Giảm",
  flat: "Không đổi",
};

export const RISK_META: Record<ChildAiReport["risk_level"], { label: string; className: string }> = {
  low: {
    label: "Nguy cơ bỏ dở: thấp",
    className: "bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300",
  },
  medium: {
    label: "Nguy cơ bỏ dở: trung bình",
    className: "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
  high: {
    label: "Nguy cơ bỏ dở: cao",
    className: "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300",
  },
};

/**
 * Nguồn của báo cáo nhận xét, viết cho phụ huynh đọc. Contract C1 chốt backend tính theo luật ("rule_based") nên phải
 * nói rõ báo cáo được tổng hợp tự động từ số liệu, không để phụ huynh tưởng là giảng viên tự viết. Nguồn lạ hiện nguyên.
 */
export function reportSourceText(source: string): string {
  if (source === "rule_based") {
    return "Tổng hợp tự động theo quy tắc cố định từ điểm số, điểm danh và thời gian học của con. Giảng viên không viết tay báo cáo này.";
  }
  return `Nguồn: ${source}`;
}

/** Nhãn trạng thái lớp (model.Class: draft, active, archived). */
export const CLASS_STATUS_LABEL: Record<string, string> = {
  draft: "Sắp mở",
  active: "Đang học",
  archived: "Đã kết thúc",
};

/** Nhãn trạng thái buổi (scheduled, in_progress, completed, cancelled). */
export const SESSION_STATUS_LABEL: Record<string, string> = {
  scheduled: "Sắp diễn ra",
  in_progress: "Đang diễn ra",
  completed: "Đã học",
  cancelled: "Đã huỷ",
};
