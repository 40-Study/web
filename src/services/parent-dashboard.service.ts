import { api } from "@/lib/api-client";

// Types
export interface ChildOverview {
  id: string;
  username: string;
  full_name?: string;
  avatar_url?: string;
  relationship: string;
  total_xp: number;
  current_streak: number;
  enrolled_courses: number;
  completed_courses: number;
  total_study_minutes: number;
  can_view_progress: boolean;
  can_view_grades: boolean;
  can_view_attendance: boolean;
}

export interface ChildCourse {
  id: string;
  course_id: string;
  course_name: string;
  course_thumbnail?: string;
  instructor_name: string;
  /** E2 (QA vòng 2): id giảng viên để phụ huynh mở hội thoại; vắng khi khoá chưa gắn giảng viên. */
  instructor_id?: string;
  progress_percent: number;
  last_accessed_at?: string;
  completed_at?: string;
  enrolled_at: string;
}

export interface ChildCoursesResponse {
  courses: ChildCourse[];
  total: number;
  page: number;
  page_size: number;
}

export interface ChildGrade {
  id: string;
  class_id: string;
  class_name: string;
  grade_type: string;
  title: string;
  score: number;
  max_score: number;
  percentage: number;
  weight: number;
  /** Người chấm (giảng viên hoặc chủ/quản trị tổ chức). Rỗng khi backend không nạp được tên. */
  graded_by?: string;
  graded_by_name?: string;
  graded_at: string;
}

export interface ChildFinalGrade {
  class_id: string;
  class_name: string;
  weighted_average: number;
  letter_grade: string;
  gpa: number;
  rank?: number;
  status: string;
}

export interface ChildGradesResponse {
  grades: ChildGrade[];
  final_grades: ChildFinalGrade[];
}

export interface ChildScheduleItem {
  class_id: string;
  class_name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room?: string;
}

export interface ChildUpcomingSession {
  id: string;
  class_id: string;
  class_name: string;
  session_number: number;
  topic?: string;
  date: string;
  start_time: string;
  end_time: string;
  room?: string;
}

export interface ChildScheduleResponse {
  weekly_schedule: ChildScheduleItem[];
  upcoming_sessions: ChildUpcomingSession[];
}

export interface ChildAttendance {
  id: string;
  class_id: string;
  class_name: string;
  session_number: number;
  date: string;
  status: string;
  check_in_time?: string;
  late_minutes: number;
}

export interface AttendanceStats {
  total_sessions: number;
  present_count: number;
  absent_count: number;
  late_count: number;
  excused_count: number;
  attendance_rate: number;
}

export interface ChildAttendanceResponse {
  records: ChildAttendance[];
  stats: AttendanceStats;
  total: number;
  page: number;
  page_size: number;
}

export interface ChildAssignment {
  id: string;
  title: string;
  type: string;
  difficulty: string;
  class_name?: string;
  due_date?: string;
  status: string;
  best_verdict?: string;
  test_cases_passed: number;
  total_test_cases: number;
  submission_count: number;
  last_submitted_at?: string;
}

export interface AssignmentStats {
  total_assignments: number;
  completed: number;
  in_progress: number;
  not_started: number;
  overdue: number;
}

export interface ChildAssignmentsResponse {
  assignments: ChildAssignment[];
  stats: AssignmentStats;
  total: number;
  page: number;
  page_size: number;
}

export interface TimetableEntry {
  effective_from?: string;
  effective_until?: string;
  schedule_id?: string;
  session_id?: string;
  class_id: string;
  class_name: string;
  day_of_week: number;
  date?: string;
  start_time: string;
  end_time: string;
  room?: string;
  topic?: string;
  status: string;
  organization_id?: string | null;
  organization_name?: string | null;
  teacher_name?: string | null;
}

export interface TimetableResponse {
  entries: TimetableEntry[];
  week?: string;
}

// ─── Route đọc mới của phụ huynh (backend PR #163, internal/dto/parent_child_*_dto.go) ───────────────────────────

/** Giá trị `?status=` backend nhận cho /assignments (repository.IsStudentAssignmentStatus); rỗng = mọi bài. */
export type ChildAssignmentStatusFilter = "" | "not_started" | "in_progress" | "completed" | "overdue";

export type InsightPeriod = "week" | "month";

/** `dto.InsightTrendMetricDto`: value/previous null = kỳ đó không có dữ liệu hoặc PH bị tắt quyền xem. */
export interface InsightTrendMetric {
  value: number | null;
  previous: number | null;
  trend: "up" | "down" | "flat";
  formula: string;
}

/** `dto.InsightCountMetricDto` */
export interface InsightCountMetric {
  value: number;
  formula: string;
}

/** `dto.ParentChildInsightsDto`. Điểm và chuyên cần là phần trăm 0..100. */
export interface ChildInsights {
  period: InsightPeriod;
  range: { from: string; to: string };
  previous_range: { from: string; to: string };
  metrics: {
    average_score: InsightTrendMetric;
    submitted_count: InsightCountMetric;
    overdue_count: InsightCountMetric;
    attendance_rate: InsightTrendMetric;
  };
  /** Một mốc mỗi ngày (week) hoặc mỗi tuần (month). */
  series: { bucket_start: string; average_score: number | null; submitted_count: number }[];
  notes: string[];
}

/** `dto.RecommendedCourseDto` = CourseResponseDTO + reason; chỉ khai các trường web dùng. */
export interface RecommendedCourse {
  id: string;
  title: string;
  slug: string;
  short_description?: string;
  thumbnail_url?: string;
  level: string;
  is_free: boolean;
  total_lessons: number;
  reason: string;
}

/** `dto.ParentChildClassItemDto` */
export interface ChildClassItem {
  id: string;
  name: string;
  course_id: string | null;
  teacher_name: string;
  instructor_id: string;
  schedule_summary: string;
  status: string;
}

export interface ChildClassesResponse {
  items: ChildClassItem[];
  total: number;
  page: number;
  page_size: number;
}

/** `dto.ParentChildClassDetailDto`. PH bị tắt quyền xem điểm → `grades` rỗng; tắt quyền điểm danh → `attendance` toàn 0
 * và `attendance_status` của mọi buổi là null. Web đọc cờ `can_view_*` của overview để nói đúng lý do. */
export interface ChildClassDetail {
  id: string;
  name: string;
  course_id: string | null;
  status: string;
  teacher: { instructor_id: string; name: string; avatar_url: string | null } | null;
  sessions: {
    id: string;
    title: string;
    start_time: string;
    end_time: string;
    status: string;
    attendance_status: string | null;
  }[];
  grades: { assignment_id: string | null; title: string; score: number; max_score: number; graded_at: string }[];
  attendance: { total_sessions: number; present: number; absent: number; late: number; excused: number };
}

/** `dto.ParentChildAssignmentDetailDto`. Điểm/nhận xét null khi chưa chấm hoặc PH bị tắt quyền xem điểm. */
export interface ChildAssignmentDetail {
  id: string;
  title: string;
  description: string;
  due_date: string | null;
  attachments: { name: string; url: string }[];
  class_id: string;
  class_name: string;
  teacher_name: string;
  status: string;
  submission: {
    status: string;
    submitted_at: string;
    score: number | null;
    max_score: number | null;
    feedback: string | null;
    graded_at: string | null;
  } | null;
}

/** Contract C1 `GET /parent/children/:id/focus` (backend lane BE-TRACK, rule-based). */
export interface ChildFocus {
  period: InsightPeriod;
  series: { bucket_start: string; focus_score: number | null; study_minutes: number }[];
}

/** Contract C1 `GET /parent/children/:id/ai-report`. `source` hiện luôn "rule_based" (tính theo luật ở backend). */
export interface ChildAiReportItem {
  value: number | null;
  text: string;
}

export interface ChildAiReport {
  summary: string;
  attendance: ChildAiReportItem;
  attitude: ChildAiReportItem;
  focus: ChildAiReportItem;
  progress_vs_goal: ChildAiReportItem;
  risk_level: "low" | "medium" | "high";
  generated_at: string;
  source: string;
}

type Envelope<T> = { message: string; data: T };

// API functions
export const parentDashboardService = {
  getChildOverview: (childId: string) =>
    api
      .get<{ message: string; data: ChildOverview }>(`/parent/children/${childId}/overview`)
      .then((r) => r.data.data),

  getChildCourses: (childId: string, page = 1, pageSize = 20) =>
    api
      .get<{ message: string; data: ChildCoursesResponse }>(
        `/parent/children/${childId}/courses`,
        { params: { page, page_size: pageSize } }
      )
      .then((r) => r.data.data),

  getChildGrades: (childId: string) =>
    api
      .get<{ message: string; data: ChildGradesResponse }>(`/parent/children/${childId}/grades`)
      .then((r) => r.data.data),

  getChildSchedule: (childId: string) =>
    api
      .get<{ message: string; data: ChildScheduleResponse }>(`/parent/children/${childId}/schedule`)
      .then((r) => r.data.data),

  getChildTimetable: (childId: string) =>
    api
      .get<{ message: string; data: TimetableResponse }>(`/parent/children/${childId}/timetable`)
      .then((r) => r.data.data),

  getChildAttendance: (childId: string, page = 1, pageSize = 20) =>
    api
      .get<{ message: string; data: ChildAttendanceResponse }>(
        `/parent/children/${childId}/attendance`,
        { params: { page, page_size: pageSize } }
      )
      .then((r) => r.data.data),

  /** `status` rỗng = không lọc (không gửi tham số, giữ đúng request cũ). Ô thống kê `stats` không theo bộ lọc. */
  getChildAssignments: (childId: string, page = 1, pageSize = 20, status: ChildAssignmentStatusFilter = "") =>
    api
      .get<{ message: string; data: ChildAssignmentsResponse }>(
        `/parent/children/${childId}/assignments`,
        { params: status ? { page, page_size: pageSize, status } : { page, page_size: pageSize } }
      )
      .then((r) => r.data.data),

  getChildAssignment: (childId: string, assignmentId: string) =>
    api
      .get<Envelope<ChildAssignmentDetail>>(`/parent/children/${childId}/assignments/${assignmentId}`)
      .then((r) => r.data.data),

  getChildClasses: (childId: string, page = 1, pageSize = 20) =>
    api
      .get<Envelope<ChildClassesResponse>>(`/parent/children/${childId}/classes`, {
        params: { page, page_size: pageSize },
      })
      .then((r) => r.data.data),

  getChildClass: (childId: string, classId: string) =>
    api.get<Envelope<ChildClassDetail>>(`/parent/children/${childId}/classes/${classId}`).then((r) => r.data.data),

  getChildInsights: (childId: string, period: InsightPeriod) =>
    api
      .get<Envelope<ChildInsights>>(`/parent/children/${childId}/insights`, { params: { period } })
      .then((r) => r.data.data),

  getChildRecommendedCourses: (childId: string, limit = 6) =>
    api
      .get<Envelope<{ items: RecommendedCourse[] }>>(`/parent/children/${childId}/recommended-courses`, {
        params: { limit },
      })
      .then((r) => r.data.data.items ?? []),

  getChildFocus: (childId: string, period: InsightPeriod) =>
    api
      .get<Envelope<ChildFocus>>(`/parent/children/${childId}/focus`, { params: { period } })
      .then((r) => r.data.data),

  getChildAiReport: (childId: string, period: InsightPeriod) =>
    api
      .get<Envelope<ChildAiReport>>(`/parent/children/${childId}/ai-report`, { params: { period } })
      .then((r) => r.data.data),
};
