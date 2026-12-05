import { api } from "@/lib/api-client";

/**
 * GET /teacher/analytics/overview?months= — số liệu tổng quan của chính giảng viên đăng nhập (backend
 * dto.TeacherAnalyticsOverviewResponse). Tỉ lệ là 0..1, null = chưa có mẫu để tính.
 */
export interface TeacherOverviewSummary {
  total_students: number;
  class_count: number;
  sessions_completed: number;
  attendance_rate: number | null;
  submission_rate: number | null;
  on_time_rate: number | null;
  quiz_attempts: number;
  quiz_average_percent: number | null;
  revenue_net: number;
}

export interface TeacherOverviewEnrollmentMonth {
  /** YYYY-MM theo giờ Việt Nam. */
  month: string;
  new_students: number;
  cumulative: number;
}

export interface TeacherOverviewAttendanceClass {
  class_id: string;
  class_name: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
  rate: number | null;
}

export interface TeacherOverviewAssignment {
  assignment_id: string;
  title: string;
  class_name: string;
  students: number;
  submitted: number;
  on_time: number;
  late: number;
  missing: number;
}

export interface TeacherOverviewQuizScores {
  attempts: number;
  average_percent: number | null;
  pass_rate: number | null;
  buckets: { label: string; count: number }[];
}

export interface TeacherOverviewRevenueMonth {
  month: string;
  gross: number;
  platform_fee: number;
  net: number;
  orders: number;
}

export interface TeacherOverviewTopLesson {
  lesson_id: string;
  title: string;
  course_title: string;
  viewers: number;
  views: number;
  completed: number;
  avg_watched_pct: number;
}

export interface TeacherAnalyticsOverview {
  months: number;
  from: string;
  to: string;
  summary: TeacherOverviewSummary;
  enrollment_trend: TeacherOverviewEnrollmentMonth[];
  attendance_by_class: TeacherOverviewAttendanceClass[];
  assignment_submissions: TeacherOverviewAssignment[];
  quiz_scores: TeacherOverviewQuizScores;
  revenue_by_month: TeacherOverviewRevenueMonth[];
  top_lessons: TeacherOverviewTopLesson[];
}

export const teacherAnalyticsOverviewService = {
  get: (months: number) =>
    api
      .get<{ data: TeacherAnalyticsOverview }>("/teacher/analytics/overview", { params: { months } })
      .then((r) => r.data.data),
};
