/** Dữ liệu mẫu cho test "Quản lý bài tập của giảng viên" (backend #251). */
import type {
  AssignmentRoster,
  AssignmentStats,
  RosterRow,
  TeacherAssignmentItem,
  TeacherTodo,
} from "@/services/assignment-manage.service";

export function assignmentItem(overrides: Partial<TeacherAssignmentItem> = {}): TeacherAssignmentItem {
  return {
    id: "a1",
    title: "Two Pointers cơ bản",
    type: "homework",
    kind: "code",
    status: "open",
    class_id: "c1",
    class_name: "K12-A",
    end_time: "2026-12-05T16:59:00Z",
    is_published: true,
    created_at: "2026-11-30T00:00:00Z",
    student_count: 30,
    submitted_count: 24,
    not_submitted_count: 6,
    unresolved_missing_count: 6,
    awaiting_finalization_count: 9,
    needs_manual_grading_count: 0,
    finalized_count: 15,
    stuck_pending_count: 0,
    judge_error_count: 0,
    pending_extension_count: 0,
    ...overrides,
  };
}

const empty = { count: 0, items: [] };

export function todo(overrides: Partial<TeacherTodo> = {}): TeacherTodo {
  return {
    generated_at: "2026-12-04T05:00:00Z",
    scope: "me",
    badge_count: 0,
    org_badge_count: null,
    pending_extensions: empty,
    awaiting_finalization: empty,
    overdue_missing: empty,
    due_soon: empty,
    stuck_submissions: empty,
    unpublished: empty,
    ...overrides,
  };
}

export function rosterRow(overrides: Partial<RosterRow> = {}): RosterRow {
  return {
    student_id: "s1",
    student_name: "Đỗ Ngọc Hân",
    user_name: "han",
    state: "awaiting_finalization",
    attempts: 1,
    latest_submission: {
      id: "sub1",
      language: "cpp",
      verdict: "wrong_answer",
      score: 70,
      test_cases_passed: 7,
      total_test_cases: 10,
      is_late: false,
      submitted_at: "2026-12-04T01:40:00Z",
      regrading: false,
    },
    ...overrides,
  };
}

export function roster(items: RosterRow[], overrides: Partial<AssignmentRoster> = {}): AssignmentRoster {
  return {
    assignment: { id: "a1", title: "Two Pointers cơ bản", type: "homework", kind: "code", status: "open", class_id: "c1", class_name: "K12-A" },
    counts: {},
    items,
    total: items.length,
    page: 1,
    page_size: 50,
    ...overrides,
  };
}

export function stats(overrides: Partial<AssignmentStats> = {}): AssignmentStats {
  return {
    assignment: {
      id: "a1",
      title: "Two Pointers cơ bản",
      type: "homework",
      kind: "code",
      status: "open",
      class_id: "c1",
      class_name: "K12-A",
      end_time: "2026-12-05T16:59:00Z",
    },
    student_count: 30,
    submitted_count: 24,
    submit_rate: 80,
    graded_count: 24,
    accepted_count: 15,
    accepted_rate: 62.5,
    average_score: 72.4,
    compile_error_count: 0,
    late_count: 2,
    awaiting_finalization_count: 9,
    finalized_count: 15,
    verdict_breakdown: { accepted: 15, wrong_answer: 9 },
    score_distribution: Array.from({ length: 10 }, (_, i) => ({ from: i * 10, to: i * 10 + 9, count: i === 9 ? 12 : 1 })),
    most_failed_tests: [{ number: 7, hidden: true, failed_count: 9, run_count: 24, fail_rate: 37.5 }],
    not_submitted: [],
    quality_warnings: [],
    ...overrides,
  };
}
