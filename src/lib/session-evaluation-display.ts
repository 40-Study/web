import type { SessionEvaluationItem } from "@/services/session-evaluation.service";

export const BAND_LABEL: Record<string, string> = {
  excellent: "Xuất sắc",
  good: "Tốt",
  average: "Trung bình",
  needs_attention: "Cần chú ý",
};

export const BAND_BADGE: Record<string, "success" | "default" | "warning" | "destructive"> = {
  excellent: "success",
  good: "default",
  average: "warning",
  needs_attention: "destructive",
};

export const SOURCE_LABEL: Record<string, string> = { live: "Buổi học trực tuyến", video: "Bài học video" };

/**
 * Mã lý do bật quiz can thiệp mà phòng live gửi lên (`use-attention-reporter`), đổi sang câu tiếng Việt cho người xem.
 * Server lưu nguyên mã (phiếu AI đọc mã); `low_focus_2_bins` là mã của luật cũ, vẫn còn trong dữ liệu đã lưu.
 */
export const INTERVENTION_REASON_LABEL: Record<string, string> = {
  off_tab_30s: "Rời tab học liên tục 30 giây",
  inattentive_30s: "Không nhìn vào bài học liên tục 30 giây (camera)",
  repeated_absence_60s: "Rời tab nhiều lần trong 1 phút",
  low_focus_2_bins: "Điểm tập trung thấp 2 lần liên tiếp",
  inattentive: "Mất tập trung",
};

/** Lý do đã là câu tiếng Việt (bài học video gửi sẵn câu) thì giữ nguyên; trống thì "Kiểm tra nhanh". */
export function interventionReasonLabel(reason: string | null | undefined): string {
  const r = reason?.trim();
  if (!r) return "Kiểm tra nhanh";
  return INTERVENTION_REASON_LABEL[r] ?? r;
}

export const KEY_MOMENT_LABEL: Record<string, string> = { strength: "Điểm mạnh", struggle: "Gặp khó", distraction: "Mất tập trung" };

/** Các điểm thành phần có dữ liệu (null = buổi này không phát sinh), nhãn tiếng Việt. */
export function scoreParts(e: SessionEvaluationItem): { label: string; value: number }[] {
  const parts: [string, number | null][] = [
    ["Tập trung", e.focus_score],
    ["Tham gia", e.engagement_score],
    ["Hiểu bài", e.comprehension_score],
    ["Kỷ luật", e.discipline_score],
  ];
  return parts.filter((p): p is [string, number] => p[1] != null).map(([label, value]) => ({ label, value }));
}

/** Id nhận xét cần mở sẵn (từ `?evaluation=` của đường dẫn thông báo), null khi không có. */
export function evaluationIdFromSearch(search: string): string | null {
  return new URLSearchParams(search).get("evaluation") || null;
}
