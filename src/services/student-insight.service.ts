/**
 * Quản lý học viên của giảng viên (backend #248, API_DOCUMENTATION.md "Quản lý học viên"): cảnh báo "Học viên cần chú ý",
 * danh sách học viên kèm chỉ số theo lớp, hồ sơ học tập theo tab, ngưỡng cảnh báo bốn cấp và chuỗi ngày học của học viên.
 * Dùng `businessRequest` để giữ `code` của 400/403/404/409/429 (INVALID_ALERT_THRESHOLD kèm field/min/max, ERR_RATE_LIMITED
 * của tính lại, STUDENT_ALERT_NOT_OPEN...).
 */

import { businessRequest } from "./business-request";

// ─── Kiểu chung ─────────────────────────────────────────────────────────────

export type AlertSignal =
  | "absent_streak"
  | "missed_assignments"
  | "score_drop"
  | "inactive"
  | "ai_needs_attention"
  | "no_parent";

export const ALERT_SIGNALS: AlertSignal[] = [
  "absent_streak",
  "missed_assignments",
  "score_drop",
  "inactive",
  "ai_needs_attention",
  "no_parent",
];

/** Mức của học viên trong lớp: high khi ≥ 2 cảnh báo mở, medium khi 1, none khi 0 (chốt 04/12). */
export type AlertLevel = "high" | "medium" | "none";
export type AlertStatus = "open" | "dismissed" | "auto_resolved";

export interface InsightUser {
  id: string;
  name: string;
  user_name: string;
  avatar_url?: string;
}

export interface InsightParent {
  id: string;
  name: string;
  avatar_url?: string;
  relationship: string;
}

export interface InsightClass {
  id: string;
  name: string;
  course_id?: string;
  course_title?: string;
}

export interface StudentAlert {
  id: string;
  signal: AlertSignal;
  student_alert_level: AlertLevel;
  student_open_alerts: number;
  status: AlertStatus;
  /** Câu tiếng Việt cụ thể backend viết sẵn. */
  reason: string;
  metadata: Record<string, unknown> | null;
  detected_at: string;
  evaluated_at: string;
  resolved_at?: string;
  resolution_reason?: string;
  dismissed_at?: string;
  dismissed_by?: string;
  dismiss_note?: string;
  student: InsightUser;
  class: InsightClass;
  parents: InsightParent[];
}

export interface StudentAlertList {
  items: StudentAlert[];
  total: number;
  page: number;
  page_size: number;
  by_signal: Partial<Record<AlertSignal, number>>;
  by_level: Partial<Record<"high" | "medium", number>>;
}

export interface StudentAlertParams {
  class_id?: string;
  course_id?: string;
  student_id?: string;
  signal?: AlertSignal | "";
  level?: "high" | "medium" | "";
  status?: AlertStatus | "all" | "";
  page?: number;
  page_size?: number;
}

export interface StudentAlertRecompute {
  class_id: string;
  opened: number;
  updated: number;
  closed: number;
}

export interface StudentMetrics {
  attendance_rate: number | null;
  attended_sessions: number;
  absent_sessions: number;
  excused_sessions: number;
  submission_rate: number | null;
  due_assignments: number;
  submitted_assignments: number;
  /** 0-100. */
  avg_score: number | null;
  graded_assignments: number;
}

export interface StudentInsightRow {
  student: InsightUser;
  class: InsightClass;
  enrolled_at: string;
  metrics: StudentMetrics;
  alert_level: AlertLevel;
  open_alerts: number;
  signals: AlertSignal[];
  last_active_date: string | null;
  inactive_days: number | null;
  current_streak: number;
  has_parent: boolean;
}

export interface StudentInsightList {
  items: StudentInsightRow[];
  total: number;
  page: number;
  page_size: number;
}

export type InsightSortKey =
  | "alert_level"
  | "open_alerts"
  | "name"
  | "class"
  | "attendance_rate"
  | "submission_rate"
  | "avg_score"
  | "last_active"
  | "enrolled_at";

export interface StudentInsightParams {
  class_id?: string;
  course_id?: string;
  alert_level?: AlertLevel | "any" | "";
  signal?: AlertSignal | "";
  q?: string;
  sort?: InsightSortKey;
  order?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

export interface LearningStreak {
  current_streak: number;
  longest_streak: number;
  last_active_date: string | null;
  inactive_days: number | null;
  active_today: boolean;
  at_risk: boolean;
  reminder_stage: "none" | "gentle" | "strong";
  last_7_days: { date: string; active: boolean }[];
  activities: string[];
}

// ─── Hồ sơ ──────────────────────────────────────────────────────────────────

export interface StudentProfileClass {
  class: InsightClass;
  class_status: string;
  enrolled_at: string;
  metrics: StudentMetrics;
  alert_level: AlertLevel;
  open_alerts: StudentAlert[];
}

export interface StudentProfileOverview {
  student: InsightUser;
  classes: StudentProfileClass[];
  streak: LearningStreak;
  parents: InsightParent[];
  has_parent: boolean;
}

export type ProfileAssignmentStatus = "submitted" | "late" | "missed" | "pending" | "not_required";

export interface StudentProfileAssignment {
  assignment_id: string;
  title: string;
  type: string;
  class: InsightClass;
  deadline: string | null;
  status: ProfileAssignmentStatus;
  submissions: number;
  best_score: number | null;
  last_submitted_at: string | null;
  last_verdict: string | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export type ProfileAttendance = "present" | "late" | "absent" | "excused" | "not_recorded";

export interface StudentProfileAbsenceRequest {
  id: string;
  status: string;
  reason: string;
  requester_role: string;
  created_at: string;
  reviewed_at?: string;
  review_note?: string;
}

export interface StudentProfileSession {
  session_id: string;
  session_number: number;
  topic?: string;
  date: string;
  start_time: string;
  end_time: string;
  session_status: string;
  class: InsightClass;
  attendance: ProfileAttendance;
  late_minutes: number;
  absence_requests: StudentProfileAbsenceRequest[];
}

export interface StudentProfileAttendanceList extends Paged<StudentProfileSession> {
  summary: StudentMetrics;
}

export interface StudentProfileGrade {
  id: string;
  column_id?: string;
  title: string;
  grade_type: string;
  score: number;
  max_score: number;
  weight: number;
  graded_at: string;
  feedback?: string;
}

export interface StudentProfileGradebook {
  class: InsightClass;
  grades: StudentProfileGrade[];
  final_grade: {
    weighted_average: number;
    letter_grade?: string;
    gpa?: number;
    rank?: number;
    status: string;
    finalized_at?: string;
  } | null;
}

export interface StudentProfileCourseProgress {
  course_id: string;
  course_title: string;
  progress_percentage: number;
  completed_lessons: number;
  total_lessons: number;
  video_watched_seconds: number;
  time_spent_seconds: number;
  enrolled_at: string;
  last_accessed_at: string | null;
  completed_at: string | null;
}

export interface StudentProfileEvaluation {
  id: string;
  source_type: string;
  session_title: string;
  context_title: string;
  class_id?: string;
  course_id?: string;
  overall_score: number;
  focus_score: number | null;
  engagement_score: number | null;
  comprehension_score: number | null;
  discipline_score: number | null;
  performance_band: string;
  risk_level: string;
  ai_analysis: unknown;
  session_started_at: string;
  created_at: string;
}

// ─── Ngưỡng ─────────────────────────────────────────────────────────────────

export interface EffectiveAlertThresholds {
  absent_enabled: boolean;
  absent_consecutive: number;
  missed_enabled: boolean;
  missed_consecutive: number;
  score_drop_enabled: boolean;
  score_drop_percent: number;
  score_window: number;
  inactive_enabled: boolean;
  inactive_days: number;
  ai_needs_attention_enabled: boolean;
  no_parent_enabled: boolean;
}

export type ThresholdField = keyof EffectiveAlertThresholds;

/** Giá trị của MỘT cấp: `null` = kế thừa cấp trên. PUT ghi thay cả dòng. */
export type AlertThresholdValues = { [K in ThresholdField]: EffectiveAlertThresholds[K] | null };

export type ThresholdSource = "default" | "teacher" | "class" | "student";
export type ThresholdScope = "teacher" | "class" | "student";

export interface AlertThresholdsResponse {
  scope: ThresholdScope;
  teacher_id?: string;
  class_id?: string;
  student_id?: string;
  values: AlertThresholdValues;
  inherited: EffectiveAlertThresholds;
  effective: EffectiveAlertThresholds;
  sources: Partial<Record<ThresholdField, ThresholdSource>>;
  defaults: EffectiveAlertThresholds;
  updated_at?: string;
}

/** Cấp đang sửa ở màn ngưỡng: Toàn bộ (cấp giảng viên), một lớp, hoặc một học viên trong lớp. */
export type ThresholdTarget =
  | { scope: "teacher" }
  | { scope: "class"; classId: string }
  | { scope: "student"; classId: string; studentId: string };

function thresholdUrl(target: ThresholdTarget): string {
  const base = "/teachers/me/alert-thresholds";
  if (target.scope === "teacher") return base;
  if (target.scope === "class") return `${base}/classes/${target.classId}`;
  return `${base}/classes/${target.classId}/students/${target.studentId}`;
}

/** Bỏ tham số rỗng: backend coi giá trị lọc sai là 400 INVALID_INSIGHT_FILTER. */
export function compactParams<T extends object>(params: T): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")
  ) as Record<string, string | number>;
}

const alerts = "/teachers/me/student-alerts";
const insights = "/teachers/me/student-insights";

export const studentInsightService = {
  listAlerts: (params: StudentAlertParams = {}) =>
    businessRequest<StudentAlertList>({ method: "GET", url: alerts, params: compactParams(params) }),

  dismissAlert: (alertId: string, note?: string) =>
    businessRequest<StudentAlert>({
      method: "POST",
      url: `${alerts}/${alertId}/dismiss`,
      data: note?.trim() ? { note: note.trim() } : {},
    }),

  /** Mỗi lớp tối đa 1 lần/phút (429 ERR_RATE_LIMITED). */
  recompute: (classId: string) =>
    businessRequest<StudentAlertRecompute>({ method: "POST", url: `${alerts}/recompute`, params: { class_id: classId } }),

  listStudents: (params: StudentInsightParams = {}) =>
    businessRequest<StudentInsightList>({ method: "GET", url: insights, params: compactParams(params) }),

  /** Mọi dòng khớp bộ lọc (lặp trang 100) — cho Xuất CSV theo bộ lọc. Dừng ở 50 trang để không treo nếu total sai. */
  listAllStudents: async (params: StudentInsightParams) => {
    const items: StudentInsightRow[] = [];
    for (let page = 1; page <= 50; page++) {
      const res = await businessRequest<StudentInsightList>({
        method: "GET",
        url: insights,
        params: compactParams({ ...params, page, page_size: 100 }),
      });
      items.push(...res.items);
      if (res.items.length === 0 || items.length >= res.total) break;
    }
    return items;
  },

  getProfile: (studentId: string, classId?: string) =>
    businessRequest<StudentProfileOverview>({
      method: "GET",
      url: `${insights}/${studentId}`,
      params: compactParams({ class_id: classId }),
    }),

  getAssignments: (studentId: string, params: { class_id?: string; page?: number; page_size?: number } = {}) =>
    businessRequest<Paged<StudentProfileAssignment>>({
      method: "GET",
      url: `${insights}/${studentId}/assignments`,
      params: compactParams(params),
    }),

  getAttendance: (studentId: string, params: { class_id?: string; page?: number; page_size?: number } = {}) =>
    businessRequest<StudentProfileAttendanceList>({
      method: "GET",
      url: `${insights}/${studentId}/attendance`,
      params: compactParams(params),
    }),

  getGrades: (studentId: string, classId?: string) =>
    businessRequest<{ classes: StudentProfileGradebook[] }>({
      method: "GET",
      url: `${insights}/${studentId}/grades`,
      params: compactParams({ class_id: classId }),
    }),

  getProgress: (studentId: string, classId?: string) =>
    businessRequest<{ courses: StudentProfileCourseProgress[] }>({
      method: "GET",
      url: `${insights}/${studentId}/progress`,
      params: compactParams({ class_id: classId }),
    }),

  getEvaluations: (studentId: string, params: { class_id?: string; page?: number; page_size?: number } = {}) =>
    businessRequest<Paged<StudentProfileEvaluation>>({
      method: "GET",
      url: `${insights}/${studentId}/ai-evaluations`,
      params: compactParams(params),
    }),

  getThresholds: (target: ThresholdTarget) =>
    businessRequest<AlertThresholdsResponse>({ method: "GET", url: thresholdUrl(target) }),

  putThresholds: (target: ThresholdTarget, values: AlertThresholdValues) =>
    businessRequest<AlertThresholdsResponse>({ method: "PUT", url: thresholdUrl(target), data: values }),

  /** Chỉ cấp lớp/học viên có DELETE; cấp giảng viên bỏ ghi đè bằng PUT toàn `null`. */
  deleteThresholds: (target: Exclude<ThresholdTarget, { scope: "teacher" }>) =>
    businessRequest<AlertThresholdsResponse>({ method: "DELETE", url: thresholdUrl(target) }),

  /** Chuỗi ngày học của chính học viên (vai đang dùng phải là học sinh, khác thì 403 NOT_STUDENT). */
  getMyLearningStreak: () => businessRequest<LearningStreak>({ method: "GET", url: "/student/learning-streak" }),
};
