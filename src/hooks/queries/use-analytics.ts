/**
 * React Query hooks for analytics data
 */

import { useQuery } from "@tanstack/react-query";
import { analyticsService, retryUnlessFeatureUnavailable } from "@/services/analytics.service";

export const analyticsKeys = {
  all: ["analytics"] as const,
  livestream: (sessionId: string) => [...analyticsKeys.all, "livestream", sessionId] as const,
  assignment: (assignmentId: string) => [...analyticsKeys.all, "assignment", assignmentId] as const,
  participants: (sessionId: string) => [...analyticsKeys.all, "participants", sessionId] as const,
  myQuizzes: () => [...analyticsKeys.all, "my-quizzes"] as const,
  quizStatistics: (quizId: string) => [...analyticsKeys.all, "quiz-statistics", quizId] as const,
  questionStats: (quizId: string) => [...analyticsKeys.all, "question-stats", quizId] as const,
  rewindHeatmap: (courseId: string, lessonId: string) =>
    [...analyticsKeys.all, "rewind-heatmap", courseId, lessonId] as const,
};

/** Session-level engagement analytics */
export function useLivestreamAnalytics(sessionId: string) {
  return useQuery({
    queryKey: analyticsKeys.livestream(sessionId),
    queryFn: () => analyticsService.getLivestreamAnalytics(sessionId),
    enabled: !!sessionId,
  });
}

/** Assignment performance statistics */
export function useAssignmentAnalytics(assignmentId: string) {
  return useQuery({
    queryKey: analyticsKeys.assignment(assignmentId),
    queryFn: () => analyticsService.getAssignmentAnalytics(assignmentId),
    enabled: !!assignmentId,
  });
}

/** Quiz do giảng viên tạo — nguồn của ô chọn quiz trên trang Thống kê. */
export function useMyQuizzes() {
  return useQuery({
    queryKey: analyticsKeys.myQuizzes(),
    queryFn: () => analyticsService.getMyQuizzes(),
  });
}

export function useQuizStatistics(quizId: string) {
  return useQuery({
    queryKey: analyticsKeys.quizStatistics(quizId),
    queryFn: () => analyticsService.getQuizStatistics(quizId),
    enabled: !!quizId,
  });
}

/** Route của contract C1 làm song song ở backend: 404/501/503 = chưa có, không retry (xem isFeatureUnavailableError). */
const retryUnlessUnavailable = retryUnlessFeatureUnavailable;

export function useQuizQuestionStats(quizId: string) {
  return useQuery({
    queryKey: analyticsKeys.questionStats(quizId),
    queryFn: () => analyticsService.getQuizQuestionStats(quizId),
    enabled: !!quizId,
    retry: retryUnlessUnavailable,
  });
}

export function useRewindHeatmap(courseId: string, lessonId: string) {
  return useQuery({
    queryKey: analyticsKeys.rewindHeatmap(courseId, lessonId),
    queryFn: () => analyticsService.getRewindHeatmap(courseId, lessonId),
    enabled: !!courseId && !!lessonId,
    retry: retryUnlessUnavailable,
  });
}

/** Per-participant breakdown for a session */
export function useParticipantAnalytics(sessionId: string) {
  return useQuery({
    queryKey: analyticsKeys.participants(sessionId),
    queryFn: () => analyticsService.getParticipantAnalytics(sessionId),
    enabled: !!sessionId,
  });
}
