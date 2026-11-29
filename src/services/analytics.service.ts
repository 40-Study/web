/**
 * Analytics service — session and assignment analytics data
 *
 * QA hồi quy 03/10 (B-01): backend là nguồn sự thật cho tên trường
 * (backend/internal/dto/analyticsDTO.go). Trước đây kiểu ở đây khai các trường backend không hề
 * trả (join_timeline, total_participants, participants[]...) nên trang Thống kê đọc
 * `undefined.map` và sập khi nhập Session ID hợp lệ. Giữ đúng tên backend, không thêm trường tự bịa.
 */

import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";

// ─── Types ───────────────────────────────────────────────────────────────────

/** `dto.AnalyticsResponseDTO` */
export interface AnalyticsResponseDTO {
  session_id: string;
  peak_viewers: number;
  total_viewers: number;
  total_messages: number;
  avg_watch_time_secs: number;
}

/** `dto.AssignmentAnalyticsDTO` */
export interface AssignmentAnalyticsDTO {
  assignment_id: string;
  total_submissions: number;
  accepted_count: number;
  acceptance_rate: number;
  avg_execution_time: number;
  avg_memory_used: number;
  difficulty: string;
  success_rate_by_level: Record<string, number>;
}

/** `dto.ParticipantAnalyticsDTO` — tổng hợp theo vai trò, không có danh sách từng người. */
export interface ParticipantAnalyticsDTO {
  session_id: string;
  active_count: number;
  total_joined: number;
  by_role: Record<string, number>;
}

/** `dto.QuizStatisticsDTO` (decimal được backend serialize thành số). `pass_rate` là phần trăm 0..100. */
export interface QuizStatisticsDTO {
  quiz_id: string;
  title: string;
  total_attempts: number;
  average_score: number;
  highest_score: number;
  lowest_score: number;
  pass_rate: number;
  average_time_seconds: number;
}

/** Contract C1 `GET /quizzes/:id/question-stats`. Tỷ lệ là 0..1; `avg_think_seconds` null khi không có dữ liệu giờ. */
export interface QuizQuestionStat {
  question_id: string;
  content: string;
  attempts: number;
  wrong_rate: number;
  first_try_correct_rate: number;
  avg_think_seconds: number | null;
}

/** Contract C1 `GET /teacher/courses/:courseId/rewind-heatmap?lesson_id=`. */
export interface RewindHeatmapDTO {
  lesson_id: string;
  duration_seconds: number;
  buckets: { from_seconds: number; to_seconds: number; rewind_count: number }[];
}

/** Một dòng của `dto.QuizListDTO.data` (GET /me/quizzes); chỉ khai trường web dùng. */
export interface MyQuizItem {
  id: string;
  title: string;
  lesson_id?: string;
  course_id?: string;
  question_count: number;
}

type ApiResponse<T> = { message: string; data: T };

/**
 * Route chưa triển khai (404/501) hoặc tạm tắt (503): API của contract C1 đang làm song song ở backend. Nơi gọi hiện
 * "chưa có dữ liệu" tử tế thay vì báo lỗi đỏ và không retry. Lỗi khác (5xx, mất mạng) vẫn là lỗi có nút "Thử lại".
 */
export function isFeatureUnavailableError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 501 || error.status === 503);
}

/** `retry` của react-query cho các route trên: chưa khả dụng thì dừng ngay, lỗi khác thử tối đa 3 lần như mặc định. */
export function retryUnlessFeatureUnavailable(failureCount: number, error: unknown): boolean {
  return !isFeatureUnavailableError(error) && failureCount < 3;
}

// ─── Service ─────────────────────────────────────────────────────────────────

export const analyticsService = {
  /** GET /analytics/livestream/:sessionId — session-level analytics */
  getLivestreamAnalytics: (sessionId: string) =>
    api
      .get<ApiResponse<AnalyticsResponseDTO>>(`/analytics/livestream/${sessionId}`)
      .then((r) => r.data.data),

  /** GET /analytics/assignment/:assignmentId — assignment performance stats */
  getAssignmentAnalytics: (assignmentId: string) =>
    api
      .get<ApiResponse<AssignmentAnalyticsDTO>>(`/analytics/assignment/${assignmentId}`)
      .then((r) => r.data.data),

  /** GET /analytics/participants/:sessionId — participant counts by role */
  getParticipantAnalytics: (sessionId: string) =>
    api
      .get<ApiResponse<ParticipantAnalyticsDTO>>(`/analytics/participants/${sessionId}`)
      .then((r) => r.data.data),

  /** GET /me/quizzes — quiz do giảng viên đang đăng nhập tạo (để chọn quiz xem thống kê). */
  getMyQuizzes: (pageSize = 100) =>
    api
      .get<ApiResponse<{ data: MyQuizItem[]; total: number }>>("/me/quizzes", { params: { page: 1, page_size: pageSize } })
      .then((r) => r.data.data.data ?? []),

  /** GET /quizzes/:id/statistics — điểm trung bình/cao/thấp, tỷ lệ đạt. */
  getQuizStatistics: (quizId: string) =>
    api.get<ApiResponse<QuizStatisticsDTO>>(`/quizzes/${quizId}/statistics`).then((r) => r.data.data),

  /** GET /quizzes/:id/question-stats — số liệu theo từng câu (contract C1). */
  getQuizQuestionStats: (quizId: string) =>
    api
      .get<ApiResponse<{ items: QuizQuestionStat[] }>>(`/quizzes/${quizId}/question-stats`)
      .then((r) => r.data.data.items ?? []),

  /** GET /teacher/courses/:courseId/rewind-heatmap?lesson_id= — đoạn video học viên tua lại (contract C1). */
  getRewindHeatmap: (courseId: string, lessonId: string) =>
    api
      .get<ApiResponse<RewindHeatmapDTO>>(`/teacher/courses/${courseId}/rewind-heatmap`, {
        params: { lesson_id: lessonId },
      })
      .then((r) => r.data.data),
};
