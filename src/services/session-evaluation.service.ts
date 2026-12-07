import { api } from "@/lib/api-client";

type R<T> = { message: string; data: T };

export type PerformanceBand = "excellent" | "good" | "average" | "needs_attention";

export interface SessionKeyMoment {
  timestamp_label: string;
  kind: "strength" | "struggle" | "distraction" | string;
  description: string;
}

export interface SessionAIAnalysis {
  headline: string;
  summary: string;
  strengths: string[] | null;
  areas_to_improve: string[] | null;
  parent_action_items: string[] | null;
  student_next_steps: string[] | null;
  topic_mastery: string;
  key_moments: SessionKeyMoment[] | null;
}

/** Một dòng danh sách (backend dto.SessionEvaluationItemDTO, các trường web dùng). */
export interface SessionEvaluationItem {
  id: string;
  student_id: string;
  source_type: "video" | "live" | string;
  session_title: string;
  context_title: string;
  session_started_at: string;
  session_ended_at: string;
  overall_score: number;
  focus_score: number | null;
  engagement_score: number | null;
  comprehension_score: number | null;
  discipline_score: number | null;
  performance_band: PerformanceBand | string;
  headline: string;
  summary: string;
  parent_viewed_at?: string | null;
  parent_note?: string | null;
  created_at: string;
  /** Phụ huynh không có quyền xem điểm: điểm hiểu bài và nhận xét về điểm đã bị lược bỏ. */
  grades_hidden: boolean;
}

export interface SessionEvaluationDetail extends SessionEvaluationItem {
  ai_analysis: SessionAIAnalysis;
}

export interface SessionEvaluationList {
  items: SessionEvaluationItem[];
  total: number;
  page: number;
  page_size: number;
}

/** Ai đang xem: học viên xem của chính mình, phụ huynh xem của con (cần liên kết + quyền xem tiến độ). */
export type SessionEvaluationScope = { kind: "student" } | { kind: "parent"; childId: string };

function base(scope: SessionEvaluationScope): string {
  return scope.kind === "student" ? "/me/session-evaluations" : `/parent/children/${encodeURIComponent(scope.childId)}/session-evaluations`;
}

/**
 * Nhận xét sau buổi học (đánh giá hiệu suất từng buổi học trực tuyến/bài video, sinh khi buổi kết thúc):
 * `GET /me/session-evaluations[/:id]` cho học viên, `GET /parent/children/:id/session-evaluations[/:evalId]` cho phụ huynh.
 */
export const sessionEvaluationService = {
  list: (scope: SessionEvaluationScope, page: number, pageSize: number) =>
    api
      .get<R<SessionEvaluationList>>(base(scope), { params: { page, page_size: pageSize } })
      .then((r) => r.data.data),
  get: (scope: SessionEvaluationScope, id: string) =>
    api.get<R<SessionEvaluationDetail>>(`${base(scope)}/${encodeURIComponent(id)}`).then((r) => r.data.data),
};
