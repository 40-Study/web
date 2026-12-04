/**
 * Quản lý bài tập của giảng viên (backend PR #251, API_DOCUMENTATION.md mục "Quản lý bài tập của giảng viên (2026-12-04)"):
 * trang "Việc cần làm", danh sách bài có lọc, chi tiết bài (thống kê, học viên, gia hạn), nhắc nộp, chốt điểm hàng loạt,
 * cho 0 điểm, gia hạn chung / đóng sớm / mở lại, nhân bản, chấm lại.
 *
 * Mọi lời gọi đi qua `businessRequest` để giữ `code` của lỗi 400/403/404/409 (REMINDER_COOLDOWN kèm `next_allowed_at`,
 * ASSIGNMENT_NOT_OVERDUE, GRADES_FINALIZED...). Interceptor chung đổi 403/404 thành lỗi có code cứng nên sẽ làm mất các mã này.
 */
import { businessRequest } from "./business-request";
import type { AssignmentResponseDTO, AssignmentType } from "./assignment.service";

// ─── Kiểu chung ────────────────────────────────────────────────────────────

export type ManageScope = "me" | "org";
export type AssignmentKind = "code" | "multiple_choice" | "essay";
export type AssignmentManageStatus = "draft" | "scheduled" | "open" | "past_due" | "closed";

export interface TeacherAssignmentRef {
  id: string;
  title: string;
  type: AssignmentType;
  kind: AssignmentKind;
  status: AssignmentManageStatus;
  class_id?: string;
  class_name?: string;
  session_id?: string;
  start_time?: string;
  end_time?: string;
  closed_at?: string;
}

export interface TeacherAssignmentItem extends TeacherAssignmentRef {
  is_published: boolean;
  created_at: string;
  student_count: number;
  submitted_count: number;
  not_submitted_count: number;
  unresolved_missing_count: number;
  awaiting_finalization_count: number;
  needs_manual_grading_count: number;
  finalized_count: number;
  stuck_pending_count: number;
  judge_error_count: number;
  pending_extension_count: number;
}

export interface TodoBucket<T> {
  count: number;
  items: T[];
}

export interface TodoExtensionItem {
  request_id: string;
  assignment_id: string;
  assignment_title: string;
  class_id?: string;
  class_name?: string;
  student_id: string;
  student_name: string;
  reason: string;
  requested_days: number;
  requested_until?: string;
  created_at: string;
}

export interface TeacherTodo {
  generated_at: string;
  scope: ManageScope;
  badge_count: number;
  org_badge_count?: number | null;
  pending_extensions: TodoBucket<TodoExtensionItem>;
  awaiting_finalization: TodoBucket<TeacherAssignmentItem>;
  overdue_missing: TodoBucket<TeacherAssignmentItem>;
  due_soon: TodoBucket<TeacherAssignmentItem>;
  stuck_submissions: TodoBucket<TeacherAssignmentItem>;
  unpublished: TodoBucket<TeacherAssignmentItem>;
}

export interface TeacherTodoCount {
  scope: ManageScope;
  badge_count: number;
  org_badge_count?: number | null;
  pending_extensions: number;
  awaiting_finalization: number;
  overdue_missing: number;
  stuck_submissions: number;
  due_soon: number;
  unpublished: number;
}

export type AssignmentListStatusFilter = AssignmentManageStatus | "awaiting_finalization";
export type AssignmentListSort = "due_asc" | "due_desc" | "created_desc" | "created_asc" | "title_asc" | "awaiting_desc";

export interface TeacherAssignmentListParams {
  scope?: ManageScope;
  class_id?: string;
  status?: AssignmentListStatusFilter[];
  type?: AssignmentType[];
  kind?: AssignmentKind[];
  due_from?: string;
  due_to?: string;
  q?: string;
  sort?: AssignmentListSort;
  page?: number;
  page_size?: number;
}

export interface TeacherAssignmentList {
  items: TeacherAssignmentItem[];
  total: number;
  page: number;
  page_size: number;
}

// ─── Chi tiết bài ──────────────────────────────────────────────────────────

export interface NotSubmittedStudent {
  student_id: string;
  student_name: string;
  user_name: string;
  avatar_url?: string;
  last_reminded_at?: string;
  can_remind_at?: string;
}

export interface QualityWarning {
  code: "LOW_ACCEPTED_RATE" | "TEST_HOTSPOT" | "MANY_COMPILE_ERRORS" | string;
  message: string;
  value: number;
  test_number?: number;
}

export interface AssignmentStats {
  assignment: TeacherAssignmentRef;
  student_count: number;
  submitted_count: number;
  submit_rate: number;
  graded_count: number;
  accepted_count: number;
  accepted_rate: number;
  average_score?: number | null;
  compile_error_count: number;
  late_count: number;
  awaiting_finalization_count: number;
  finalized_count: number;
  verdict_breakdown: Record<string, number>;
  score_distribution: { from: number; to: number; count: number }[];
  most_failed_tests: { number: number; hidden: boolean; failed_count: number; run_count: number; fail_rate: number }[];
  not_submitted: NotSubmittedStudent[];
  quality_warnings: QualityWarning[];
}

export type RosterStateFilter =
  | "all"
  | "submitted"
  | "not_submitted"
  | "awaiting_finalization"
  | "needs_manual_grading"
  | "finalized"
  | "judging"
  | "stuck";

export type RosterRowState =
  | "not_submitted"
  | "finalized"
  | "needs_manual_grading"
  | "judge_error"
  | "stuck_pending"
  | "judging"
  | "awaiting_finalization";

export interface RosterRow {
  student_id: string;
  student_name: string;
  user_name: string;
  avatar_url?: string;
  state: RosterRowState;
  attempts: number;
  latest_submission?: {
    id: string;
    language: string;
    verdict: string;
    score: number;
    test_cases_passed: number;
    total_test_cases: number;
    is_late: boolean;
    submitted_at: string;
    regrading: boolean;
  };
  grade?: { id: string; score: number; max_score: number; is_final: boolean; auto_zero: boolean };
  last_reminded_at?: string;
  can_remind_at?: string;
  extension?: {
    id: string;
    status: ExtensionStatus;
    requested_until?: string;
    approved_until?: string;
    active_until?: string;
  };
}

export interface AssignmentRoster {
  assignment: TeacherAssignmentRef;
  counts: Record<string, number>;
  items: RosterRow[];
  total: number;
  page: number;
  page_size: number;
}

// ─── Thao tác ──────────────────────────────────────────────────────────────

export interface RemindResult {
  reminded: string[];
  skipped: { student_id: string; reason: "already_submitted" | "cooldown" | string; next_allowed_at?: string }[];
  cooldown_hours: number;
}

export interface ReminderHistoryItem {
  id: string;
  student_id: string;
  student_name: string;
  sent_by: string;
  sent_by_name: string;
  message?: string;
  created_at: string;
}

export type FinalizeMode = "accepted" | "auto_graded";

export interface FinalizeResult {
  dry_run: boolean;
  items: {
    student_id: string;
    student_name: string;
    submission_id: string;
    auto_score: number;
    score: number;
    max_score: number;
    action: "create" | "keep_manual" | "replace_auto_zero";
    grade_id?: string | null;
  }[];
  finalized: number;
  created: number;
  kept_manual: number;
  replaced_auto_zero: number;
  skipped: { student_id: string; reason: string }[];
}

export interface ZeroGradesResult {
  affected: string[];
  skipped: { student_id: string; reason: string }[];
}

export interface DuplicateAssignmentInput {
  class_id: string;
  title?: string;
  start_time?: string;
  end_time?: string;
}

export interface DuplicateAssignmentResult {
  assignment: AssignmentResponseDTO;
  test_case_count: number;
  hidden_test_case_count: number;
}

export interface RegradeResult {
  marked: number;
  started: boolean;
  finalized_grades: number;
}

export type ExtensionStatus = "pending" | "approved" | "rejected";

export interface ExtensionRequest {
  id: string;
  assignment_id: string;
  student_id: string;
  student_name?: string;
  reason: string;
  requested_days: number;
  requested_until?: string;
  status: ExtensionStatus;
  reviewed_by?: string;
  reviewed_at?: string;
  review_note?: string;
  approved_until?: string;
  created_at: string;
}

/** csv cho các tham số nhiều giá trị (`status`, `type`, `kind`); mảng rỗng thì bỏ hẳn tham số. */
function csv(values?: readonly string[]): string | undefined {
  return values && values.length > 0 ? values.join(",") : undefined;
}

/** `scope=me` là mặc định của backend: không gửi để URL/khoá cache gọn như trước. */
function scopeParam(scope?: ManageScope) {
  return scope === "org" ? "org" : undefined;
}

/** Bỏ tham số rỗng/undefined để query string chỉ chứa bộ lọc đang dùng. */
function compact(params: Record<string, string | number | undefined>) {
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ""));
}

export function buildTeacherAssignmentListQuery(params: TeacherAssignmentListParams) {
  return compact({
    scope: scopeParam(params.scope),
    class_id: params.class_id,
    status: csv(params.status),
    type: csv(params.type),
    kind: csv(params.kind),
    due_from: params.due_from,
    due_to: params.due_to,
    q: params.q?.trim() || undefined,
    sort: params.sort,
    page: params.page,
    page_size: params.page_size,
  });
}

export const assignmentManageService = {
  getTodo: (params: { scope?: ManageScope; class_id?: string; limit?: number } = {}) =>
    businessRequest<TeacherTodo>({
      method: "GET",
      url: "/teacher/assignments/todo",
      params: compact({ scope: scopeParam(params.scope), class_id: params.class_id, limit: params.limit }),
    }),

  getTodoCount: (scope?: ManageScope) =>
    businessRequest<TeacherTodoCount>({
      method: "GET",
      url: "/teacher/assignments/todo/count",
      params: compact({ scope: scopeParam(scope) }),
    }),

  list: (params: TeacherAssignmentListParams) =>
    businessRequest<TeacherAssignmentList>({
      method: "GET",
      url: "/teacher/assignments",
      params: buildTeacherAssignmentListQuery(params),
    }),

  getStats: (id: string) => businessRequest<AssignmentStats>({ method: "GET", url: `/assignments/${id}/stats` }),

  getRoster: (id: string, params: { state?: RosterStateFilter; page?: number; page_size?: number } = {}) =>
    businessRequest<AssignmentRoster>({
      method: "GET",
      url: `/assignments/${id}/roster`,
      params: compact({ state: params.state && params.state !== "all" ? params.state : undefined, page: params.page, page_size: params.page_size }),
    }),

  remind: (id: string, body: { student_ids?: string[]; message?: string } = {}) =>
    businessRequest<RemindResult>({ method: "POST", url: `/assignments/${id}/reminders`, data: body }),

  getReminders: (id: string) =>
    businessRequest<ReminderHistoryItem[]>({ method: "GET", url: `/assignments/${id}/reminders` }),

  finalizeGrades: (id: string, body: { mode?: FinalizeMode; student_ids?: string[]; dry_run: boolean }) =>
    businessRequest<FinalizeResult>({ method: "POST", url: `/assignments/${id}/finalize-grades`, data: body }),

  zeroGrades: (id: string, body: { student_ids?: string[] } = {}) =>
    businessRequest<ZeroGradesResult>({ method: "POST", url: `/assignments/${id}/zero-grades`, data: body }),

  undoZeroGrades: (id: string, studentIds: string[]) =>
    businessRequest<ZeroGradesResult>({
      method: "POST",
      url: `/assignments/${id}/zero-grades/undo`,
      data: { student_ids: studentIds },
    }),

  extend: (id: string, endTime: string) =>
    businessRequest<TeacherAssignmentRef>({ method: "POST", url: `/assignments/${id}/extend`, data: { end_time: endTime } }),

  close: (id: string) => businessRequest<TeacherAssignmentRef>({ method: "POST", url: `/assignments/${id}/close`, data: {} }),

  reopen: (id: string) => businessRequest<TeacherAssignmentRef>({ method: "POST", url: `/assignments/${id}/reopen`, data: {} }),

  duplicate: (id: string, body: DuplicateAssignmentInput) =>
    businessRequest<DuplicateAssignmentResult>({ method: "POST", url: `/assignments/${id}/duplicate`, data: compact({ ...body }) }),

  /** "Giao ngay" bản nháp: POST /assignments/:id/publish không cần body (bài theo lớp không gắn buổi). */
  publish: (id: string) => businessRequest<AssignmentResponseDTO>({ method: "POST", url: `/assignments/${id}/publish`, data: {} }),

  regrade: (id: string) => businessRequest<RegradeResult>({ method: "POST", url: `/assignments/${id}/regrade`, data: {} }),

  listExtensionRequests: (id: string, status?: ExtensionStatus) =>
    businessRequest<ExtensionRequest[]>({
      method: "GET",
      url: `/assignments/${id}/extension-requests`,
      params: compact({ status }),
    }),

  approveExtension: (requestId: string, body: { approved_until?: string; note?: string } = {}) =>
    businessRequest<ExtensionRequest>({ method: "POST", url: `/extension-requests/${requestId}/approve`, data: body }),

  rejectExtension: (requestId: string, body: { note?: string } = {}) =>
    businessRequest<ExtensionRequest>({ method: "POST", url: `/extension-requests/${requestId}/reject`, data: body }),
};
