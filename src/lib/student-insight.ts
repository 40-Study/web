/**
 * Nhãn, định dạng và thông báo lỗi dùng chung cho màn "Quản lý học viên" của giảng viên (services/student-insight.service.ts).
 */

import { ApiError, NetworkError, RateLimitError } from "@/lib/errors";
import { formatScoreVi } from "@/lib/format-score-vi";
import type {
  AlertLevel,
  AlertSignal,
  AlertThresholdValues,
  AlertThresholdsResponse,
  EffectiveAlertThresholds,
  ThresholdField,
  ThresholdSource,
} from "@/services/student-insight.service";

export const SIGNAL_LABEL: Record<AlertSignal, string> = {
  absent_streak: "Vắng liên tiếp",
  missed_assignments: "Bỏ bài liên tiếp",
  score_drop: "Điểm tụt",
  inactive: "Lâu không học",
  ai_needs_attention: "AI đánh dấu",
  no_parent: "Chưa liên kết PH",
};

/** Nhãn ngắn viết thường cho dòng đếm ("2 vắng liên tiếp"). */
export const SIGNAL_COUNT_LABEL: Record<AlertSignal, string> = {
  absent_streak: "vắng liên tiếp",
  missed_assignments: "bỏ bài liên tiếp",
  score_drop: "điểm tụt",
  inactive: "lâu không học",
  ai_needs_attention: "AI đánh dấu",
  no_parent: "chưa liên kết PH",
};

export const LEVEL_LABEL: Record<AlertLevel, string> = {
  high: "Cao",
  medium: "Trung bình",
  none: "Không cảnh báo",
};

/** Màu chấm theo mức: chỉ chấm nhỏ + chữ, không tô nền (quy tắc UI của chủ dự án). */
export const LEVEL_DOT_CLASS: Record<AlertLevel, string> = {
  high: "bg-red-600",
  medium: "bg-amber-500",
  none: "bg-muted-foreground/60",
};

export const LEVEL_TEXT_CLASS: Record<AlertLevel, string> = {
  high: "text-red-700 dark:text-red-400",
  medium: "text-amber-700 dark:text-amber-400",
  none: "text-muted-foreground",
};

export const SOURCE_LABEL: Record<ThresholdSource, string> = {
  default: "Mặc định",
  teacher: "Toàn bộ",
  class: "Lớp",
  student: "Học viên",
};

export const RESOLUTION_LABEL: Record<string, string> = {
  signal_recovered: "đã đạt lại",
  signal_disabled: "tín hiệu bị tắt",
  left_class: "không còn học lớp",
  threshold_changed: "không còn đạt ngưỡng mới",
};

/** Phần trăm 1 chữ số thập phân kiểu Việt ("62,5%"); `null` = chưa có dữ liệu. */
export function formatRate(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatScoreVi(Math.round(value * 10) / 10)}%`;
}

/** Điểm TB backend lưu thang 0-100; hiển thị thang 10 như sổ điểm ("5,8"). */
export function formatAvgScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return formatScoreVi(Math.round(value) / 10);
}

/** "hôm nay" · "hôm qua" · "N ngày trước"; `null` = chưa có hoạt động trong 90 ngày. */
export function formatInactiveDays(days: number | null | undefined): string {
  if (days === null || days === undefined) return "Chưa có";
  if (days <= 0) return "hôm nay";
  if (days === 1) return "hôm qua";
  return `${days} ngày trước`;
}

// ─── Lỗi ────────────────────────────────────────────────────────────────────

/** Câu tiếng Việt cho lỗi của các route quản lý học viên (404 ngoài phạm vi, 403, 409 lớp lưu trữ, 429 tính lại...). */
export function insightErrorMessage(error: unknown, fallback = "Có lỗi xảy ra, vui lòng thử lại."): string {
  if (error instanceof NetworkError) return "Không kết nối được máy chủ. Vui lòng thử lại.";
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "ERR_RATE_LIMITED":
      return "Lớp này vừa được tính lại. Vui lòng thử lại sau 1 phút.";
    case "CLASS_ARCHIVED":
      return "Lớp đã lưu trữ nên không thay đổi được.";
    case "STUDENT_ALERT_NOT_OPEN":
      return "Cảnh báo này đã đóng.";
    case "INVALID_INSIGHT_FILTER":
      return "Bộ lọc không hợp lệ. Hãy đặt lại bộ lọc.";
    case "NOT_TEACHER":
      return "Chỉ giảng viên mới cài được ngưỡng cảnh báo.";
    case "NOT_STUDENT":
      return "Chỉ học viên mới xem được chuỗi ngày học.";
    case "INVALID_ALERT_THRESHOLD": {
      const range = thresholdErrorRange(error);
      return range ? `${THRESHOLD_FIELD_LABEL[range.field]} phải trong khoảng ${range.min}–${range.max}.` : fallback;
    }
  }
  if (error instanceof RateLimitError || error.status === 429) return "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.";
  if (error.status === 404) return "Không tìm thấy hoặc bạn không còn phụ trách học viên/lớp này.";
  if (error.status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  return fallback;
}

// ─── Ngưỡng ─────────────────────────────────────────────────────────────────

export interface NumericThresholdSpec {
  field: ThresholdField;
  min: number;
  max: number;
}

/** Miền hợp lệ của từng trường số (khớp service backend `thresholdFields`). */
export const THRESHOLD_NUMERIC_FIELDS: Record<string, NumericThresholdSpec> = {
  absent_consecutive: { field: "absent_consecutive", min: 1, max: 20 },
  missed_consecutive: { field: "missed_consecutive", min: 1, max: 20 },
  score_drop_percent: { field: "score_drop_percent", min: 5, max: 100 },
  score_window: { field: "score_window", min: 2, max: 10 },
  inactive_days: { field: "inactive_days", min: 2, max: 60 },
};

export const THRESHOLD_FIELD_LABEL: Record<ThresholdField, string> = {
  absent_enabled: "Vắng liên tiếp",
  absent_consecutive: "Số buổi vắng liên tiếp",
  missed_enabled: "Bỏ bài liên tiếp",
  missed_consecutive: "Số bài bỏ liên tiếp",
  score_drop_enabled: "Điểm tụt",
  score_drop_percent: "Mức giảm điểm",
  score_window: "Số bài so sánh",
  inactive_enabled: "Lâu không học",
  inactive_days: "Số ngày không học",
  ai_needs_attention_enabled: "AI đánh dấu cần chú ý",
  no_parent_enabled: "Chưa liên kết phụ huynh",
};

function isThresholdField(value: unknown): value is ThresholdField {
  return typeof value === "string" && value in THRESHOLD_FIELD_LABEL;
}

/** Đọc `field`/`min`/`max` của 400 INVALID_ALERT_THRESHOLD (backend đặt ở cấp trên cùng của body lỗi). */
export function thresholdErrorRange(error: unknown): { field: ThresholdField; min: number; max: number } | null {
  if (!(error instanceof ApiError) || error.code !== "INVALID_ALERT_THRESHOLD") return null;
  const body = error.responseBody ?? {};
  const field = body.field;
  const min = Number(body.min);
  const max = Number(body.max);
  if (!isThresholdField(field) || !Number.isFinite(min) || !Number.isFinite(max)) return null;
  return { field, min, max };
}

/** Bản nháp của form: ô số giữ chuỗi người dùng gõ ("" = kế thừa), bật/tắt giữ `null` = kế thừa. */
export type ThresholdDraft = {
  [K in ThresholdField]: EffectiveAlertThresholds[K] extends number ? string : boolean | null;
};

export function draftFromValues(values: AlertThresholdValues): ThresholdDraft {
  const draft = {} as Record<ThresholdField, string | boolean | null>;
  for (const key of Object.keys(THRESHOLD_FIELD_LABEL) as ThresholdField[]) {
    const v = values[key];
    if (key in THRESHOLD_NUMERIC_FIELDS) draft[key] = v === null || v === undefined ? "" : String(v);
    else draft[key] = v === null || v === undefined ? null : Boolean(v);
  }
  return draft as ThresholdDraft;
}

export type ThresholdErrors = Partial<Record<ThresholdField, string>>;

/** Kiểm miền ở client trước khi gửi (backend vẫn là nơi quyết định). */
export function validateThresholdDraft(draft: ThresholdDraft): ThresholdErrors {
  const errors: ThresholdErrors = {};
  for (const spec of Object.values(THRESHOLD_NUMERIC_FIELDS)) {
    const raw = String(draft[spec.field] ?? "").trim();
    if (raw === "") continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < spec.min || n > spec.max) {
      errors[spec.field] = `Nhập số nguyên từ ${spec.min} đến ${spec.max}.`;
    }
  }
  return errors;
}

export function valuesFromDraft(draft: ThresholdDraft): AlertThresholdValues {
  const values = {} as Record<ThresholdField, number | boolean | null>;
  for (const key of Object.keys(THRESHOLD_FIELD_LABEL) as ThresholdField[]) {
    const v = draft[key];
    if (key in THRESHOLD_NUMERIC_FIELDS) {
      const raw = String(v ?? "").trim();
      values[key] = raw === "" ? null : Number(raw);
    } else {
      values[key] = v === null || v === undefined ? null : Boolean(v);
    }
  }
  return values as AlertThresholdValues;
}

export const EMPTY_THRESHOLD_VALUES: AlertThresholdValues = valuesFromDraft(
  draftFromValues({} as AlertThresholdValues)
);

/**
 * Cấp quyết định giá trị kế thừa của một trường khi cấp này KHÔNG ghi đè (nhãn "kế thừa từ …"). Khi cấp này đang ghi đè,
 * `sources[field]` là chính cấp này và response không cho biết cấp trên nào sẽ quyết định: trả `null` (nhãn "cấp trên").
 */
export function inheritedSource(res: AlertThresholdsResponse, field: ThresholdField): ThresholdSource | null {
  const source = res.sources[field];
  if (!source || source === res.scope) return null;
  return source;
}
