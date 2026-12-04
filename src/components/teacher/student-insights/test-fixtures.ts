/** Dữ liệu mẫu cho test màn quản lý học viên (không dùng trong mã chạy thật). */
import type {
  AlertThresholdsResponse,
  EffectiveAlertThresholds,
  StudentAlert,
  StudentAlertList,
  StudentInsightRow,
} from "@/services/student-insight.service";

export const CLASS_A = { id: "11111111-1111-1111-1111-111111111111", name: "K11-B", course_id: "c1", course_title: "C++ nâng cao" };
export const CLASS_B = { id: "22222222-2222-2222-2222-222222222222", name: "K12-A", course_id: "c2", course_title: "Nhập môn" };

export function makeAlert(over: Partial<StudentAlert> = {}): StudentAlert {
  return {
    id: "a1",
    signal: "absent_streak",
    student_alert_level: "high",
    student_open_alerts: 2,
    status: "open",
    reason: "Vắng 2 buổi liên tiếp (gần nhất ngày 03/12/2026).",
    metadata: {},
    detected_at: "2026-12-03T06:00:00+07:00",
    evaluated_at: "2026-12-03T06:00:00+07:00",
    student: { id: "s1", name: "Trần Hải Long", user_name: "hailong" },
    class: CLASS_A,
    parents: [{ id: "p1", name: "Trần Văn Hùng", relationship: "parent" }],
    ...over,
  };
}

export function makeAlertList(items: StudentAlert[], over: Partial<StudentAlertList> = {}): StudentAlertList {
  return { items, total: items.length, page: 1, page_size: 100, by_signal: {}, by_level: {}, ...over };
}

export function makeRow(over: Partial<StudentInsightRow> = {}): StudentInsightRow {
  return {
    student: { id: "s1", name: "Trần Hải Long", user_name: "hailong" },
    class: CLASS_A,
    enrolled_at: "2026-09-02T00:00:00+07:00",
    metrics: {
      attendance_rate: 62.5,
      attended_sessions: 5,
      absent_sessions: 3,
      excused_sessions: 0,
      submission_rate: 55,
      due_assignments: 11,
      submitted_assignments: 6,
      avg_score: 58,
      graded_assignments: 6,
    },
    alert_level: "high",
    open_alerts: 2,
    signals: ["absent_streak"],
    last_active_date: "2026-11-27",
    inactive_days: 7,
    current_streak: 0,
    has_parent: true,
    ...over,
  };
}

export const DEFAULT_THRESHOLDS: EffectiveAlertThresholds = {
  absent_enabled: true,
  absent_consecutive: 2,
  missed_enabled: true,
  missed_consecutive: 2,
  score_drop_enabled: true,
  score_drop_percent: 20,
  score_window: 3,
  inactive_enabled: true,
  inactive_days: 7,
  ai_needs_attention_enabled: true,
  no_parent_enabled: true,
};

export function makeThresholds(over: Partial<AlertThresholdsResponse> = {}): AlertThresholdsResponse {
  return {
    scope: "class",
    class_id: CLASS_A.id,
    values: {
      absent_enabled: null,
      absent_consecutive: null,
      missed_enabled: null,
      missed_consecutive: null,
      score_drop_enabled: null,
      score_drop_percent: null,
      score_window: null,
      inactive_enabled: null,
      inactive_days: null,
      ai_needs_attention_enabled: null,
      no_parent_enabled: null,
    },
    inherited: DEFAULT_THRESHOLDS,
    effective: DEFAULT_THRESHOLDS,
    sources: {},
    defaults: DEFAULT_THRESHOLDS,
    ...over,
  };
}
