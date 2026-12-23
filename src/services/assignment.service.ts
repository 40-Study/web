/**
 * Assignment service — live assignments in livestream sessions
 * Endpoints: /assignments
 */

import { api } from "@/lib/api-client";

// ─── Types ──────────────────────────────────────────────────────────────────

export type DifficultyLevel = "easy" | "medium" | "hard";
export type ProgrammingLanguage = string;

export type AssignmentType = "live_coding" | "homework" | "project";

/** Bài nộp mới nhất của người gọi (QA5 C1). Backend cũ không trả trường này: vắng/null = chưa nộp. */
export interface MySubmissionSummary {
  id: string;
  status: string;
  score?: number | null;
  max_score?: number | null;
  submitted_at?: string;
}

export interface AssignmentResponseDTO {
  id: string;
  session_id?: string;
  class_id?: string;
  type: AssignmentType;
  title: string;
  description: string;
  difficulty: DifficultyLevel;
  language: ProgrammingLanguage[];
  /** C11: `false` = giảng viên chấm thủ công (máy chấm không chạy được ngôn ngữ này). Vắng = chấm tự động. */
  auto_grade?: boolean;
  starter_code: string;
  time_limit: number;
  memory_limit: number;
  duration_minutes: number;
  is_published: boolean;
  published_at?: string;
  start_time?: string;
  end_time?: string;
  /** Hạn nộp của NGƯỜI GỌI: bằng `extension_until` khi được duyệt gia hạn riêng, không thì bằng `end_time`. Backend cũ vắng. */
  effective_end_time?: string;
  /** Hạn riêng đã duyệt (chỉ có khi muộn hơn `end_time`). */
  extension_until?: string;
  has_extension?: boolean;
  show_in_recap: boolean;
  allow_late_submission: boolean;
  late_penalty_percent: number;
  max_late_days: number;
  grace_period_minutes: number;
  created_at: string;
  my_submission?: MySubmissionSummary | null;
}

/** Envelope thật của GET /assignments?session_id= — không bọc thêm {message,data} */
export interface AssignmentListDTO {
  data: AssignmentResponseDTO[];
  total: number;
  page: number;
  page_size: number;
}

export interface AiDraftPublishResult {
  id: string;
  title: string;
  session_id: string;
  kind: string;
  end_time?: string | null;
}

export interface SandboxResponseDTO {
  sandbox_url: string;
  token?: string;
  expires_at?: string;
}

export interface TestCaseResponseDTO {
  id: string;
  assignment_id: string;
  input: string;
  expected_output: string;
  is_hidden: boolean;
  display_order: number;
}

export interface CreateAssignmentDTO {
  /** Bắt buộc cho type="live_coding" (gắn vào 1 buổi livestream cụ thể) */
  session_id?: string;
  /** Bắt buộc cho type="homework"/"project" (giao theo lớp, không cần buổi live) */
  class_id?: string;
  type?: AssignmentType;
  title: string;
  description: string;
  difficulty: DifficultyLevel;
  language: ProgrammingLanguage[];
  starter_code?: string;
  time_limit?: number;
  memory_limit?: number;
  start_time?: string;
  end_time?: string;
  allow_late_submission?: boolean;
  late_penalty_percent?: number;
  max_late_days?: number;
  grace_period_minutes?: number;
}

export type UpdateAssignmentDTO = Partial<
  Pick<
    CreateAssignmentDTO,
    | "title"
    | "description"
    | "difficulty"
    | "language"
    | "starter_code"
    | "time_limit"
    | "memory_limit"
    | "start_time"
    | "end_time"
  >
>;

export interface CreateTestCaseDTO {
  input: string;
  expected_output: string;
  is_hidden?: boolean;
  display_order?: number;
}

type R<T> = { message: string; data: T };

// ─── Service ────────────────────────────────────────────────────────────────

export const assignmentService = {
  /** GET /assignments?session_id=&page=&page_size= — trả raw {data,total,page,page_size} */
  getBySession: (sessionId: string, page = 1, pageSize = 50) =>
    api
      .get<AssignmentListDTO>("/assignments", { params: { session_id: sessionId, page, page_size: pageSize } })
      .then((r) => r.data),

  /**
   * GET /me/assignments?page=&page_size= — MỌI bài tập học viên đang đăng nhập thấy được (mọi lớp/buổi của họ),
   * cùng dạng phần tử với `getBySession` kể cả `my_submission`, trả raw {data,total,page,page_size} (QA7 S7-09, C16).
   * Backend cũ chưa có route này trả 404: `fetchMyAssignments` rơi về cách gọi từng buổi.
   */
  getMine: (page = 1, pageSize = 100) =>
    api
      .get<AssignmentListDTO>("/me/assignments", { params: { page, page_size: pageSize } })
      .then((r) => r.data),

  /**
   * GET /classes/:classId/assignments — bài tập của một lớp, trả raw {data,total,page,page_size} như getBySession.
   * Quản lý lớp (giảng viên, chủ khoá, admin, chủ/quản trị tổ chức của lớp) thấy cả bản nháp; học viên đang học
   * chỉ thấy bản đã công bố; lớp không xem được là 404.
   */
  getByClass: (classId: string, page = 1, pageSize = 50) =>
    api
      .get<AssignmentListDTO>(`/classes/${classId}/assignments`, { params: { page, page_size: pageSize } })
      .then((r) => r.data),

  /**
   * Mọi bài của lớp: đọc lần lượt các trang (100 dòng/trang, trần của backend) tới khi đủ `total`.
   * Bài gắn buổi cũng mang class_id nên chỉ đọc trang 1 có thể đẩy bài không gắn buổi ra ngoài.
   */
  getAllByClass: async (classId: string): Promise<AssignmentResponseDTO[]> => {
    const PAGE_SIZE = 100;
    const MAX_PAGES = 50;
    const rows: AssignmentResponseDTO[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { data: res } = await api.get<AssignmentListDTO>(`/classes/${classId}/assignments`, {
        params: { page, page_size: PAGE_SIZE },
      });
      const batch = res.data ?? [];
      rows.push(...batch);
      if (batch.length < PAGE_SIZE || rows.length >= (res.total ?? 0)) break;
    }
    return rows;
  },

  /** POST /assignments — create */
  create: (dto: CreateAssignmentDTO) =>
    api.post<R<AssignmentResponseDTO>>("/assignments", dto).then((r) => r.data.data),

  /** GET /assignments/:id */
  getById: (id: string) =>
    api.get<R<AssignmentResponseDTO>>(`/assignments/${id}`).then((r) => r.data.data),

  /** GET /assignments/:id/sandbox */
  getSandbox: (id: string) =>
    api.get<R<SandboxResponseDTO>>(`/assignments/${id}/sandbox`).then((r) => r.data.data),

  /** PUT /assignments/:id */
  update: (id: string, dto: UpdateAssignmentDTO) =>
    api.put<R<AssignmentResponseDTO>>(`/assignments/${id}`, dto).then((r) => r.data.data),

  /** DELETE /assignments/:id */
  delete: (id: string) =>
    api.delete<R<null>>(`/assignments/${id}`).then((r) => r.data),

  /** POST /assignments/:id/publish — publish with session_id */
  publish: (id: string, sessionId: string) =>
    api
      .post<R<AssignmentResponseDTO>>(`/assignments/${id}/publish`, { session_id: sessionId })
      .then((r) => r.data.data),

  /**
   * POST /assignments/ai-drafts/:draftId/publish — giao bài từ bản nháp AI soạn (tạo + công bố cho buổi live, bắt đầu
   * ngay). Bản nháp dùng một lần: lần hai trả 404 `AI_DRAFT_NOT_FOUND`.
   */
  publishAiDraft: (draftId: string) =>
    api
      .post<R<AiDraftPublishResult>>(`/assignments/ai-drafts/${encodeURIComponent(draftId)}/publish`, {})
      .then((r) => r.data.data),

  /** POST /assignments/:id/unpublish */
  unpublish: (id: string) =>
    api.post<R<null>>(`/assignments/${id}/unpublish`, {}).then((r) => r.data),

  // ── Test Cases ────────────────────────────────────────────────────────────

  /** GET /assignments/:id/testcases */
  getTestCases: (id: string) =>
    api.get<R<TestCaseResponseDTO[]>>(`/assignments/${id}/testcases`).then((r) => r.data.data),

  /** POST /assignments/:id/testcases */
  createTestCase: (id: string, data: CreateTestCaseDTO) =>
    api
      .post<R<TestCaseResponseDTO>>(`/assignments/${id}/testcases`, data)
      .then((r) => r.data.data),

  /** POST /assignments/:id/testcases/import — bulk import */
  importTestCases: (id: string, testCases: CreateTestCaseDTO[]) =>
    api
      .post<R<TestCaseResponseDTO[]>>(`/assignments/${id}/testcases/import`, {
        test_cases: testCases,
      })
      .then((r) => r.data.data),

  /** DELETE /assignments/:id/testcases/:testcaseId */
  deleteTestCase: (id: string, testcaseId: string) =>
    api.delete<R<null>>(`/assignments/${id}/testcases/${testcaseId}`).then((r) => r.data),
};
