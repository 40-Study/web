/**
 * A4 Chấm nhanh: hàng chờ (chờ chốt / tất cả / đã chốt), code + kết quả test của bài nộp mới nhất, điểm gợi ý từ máy
 * chấm, "Lưu & chốt" tạo điểm rồi chốt và sang bài kế, phím J/K.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { roster, rosterRow } from "@/test/assignment-manage-fixtures";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { getRoster: vi.fn() },
}));
vi.mock("@/services/submission.service", () => ({ submissionService: { getByAssignment: vi.fn() } }));
vi.mock("@/services/grade.service", () => ({ gradeService: { createGrade: vi.fn(), updateGrade: vi.fn() } }));

import { assignmentManageService } from "@/services/assignment-manage.service";
import { submissionService } from "@/services/submission.service";
import { gradeService } from "@/services/grade.service";
import { QuickGrade, filterQueue, suggestedScore } from "./quick-grade";

const assignment = { id: "a1", title: "Two Pointers cơ bản", type: "homework" as const, kind: "code" as const, status: "open" as const, class_id: "c1" };
const rows = [
  rosterRow({ student_id: "s1", student_name: "Đỗ Ngọc Hân" }),
  rosterRow({
    student_id: "s2",
    student_name: "Vũ Quang Huy",
    latest_submission: { ...rosterRow().latest_submission!, id: "sub2", score: 80, test_cases_passed: 8 },
  }),
  rosterRow({ student_id: "s3", student_name: "Hoàng Minh Khôi", state: "finalized", grade: { id: "g3", score: 10, max_score: 10, is_final: true, auto_zero: false } }),
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(assignmentManageService.getRoster).mockResolvedValue(roster(rows));
  vi.mocked(submissionService.getByAssignment).mockResolvedValue({
    data: [
      {
        id: "sub1",
        assignment_id: "a1",
        user_id: "s1",
        language: "cpp",
        code: "int main() { return 0; }",
        verdict: "wrong_answer",
        score: 70,
        execution_time: 0,
        memory_used: 0,
        test_cases_passed: 7,
        total_test_cases: 10,
        tests: [
          { number: 1, hidden: false, status: "accepted", execution_time_ms: 4 },
          { number: 3, hidden: true, status: "wrong_answer", execution_time_ms: 2 },
        ],
        created_at: "2026-12-04T01:40:00Z",
      },
    ],
    total: 1,
    page: 1,
    page_size: 100,
  } as never);
  vi.mocked(gradeService.createGrade).mockResolvedValue({ id: "gNew" } as never);
  vi.mocked(gradeService.updateGrade).mockResolvedValue({ id: "gNew" } as never);
});

describe("hàng chờ", () => {
  it("filterQueue và điểm gợi ý thang 10", () => {
    expect(filterQueue(rows, "pending").map((r) => r.student_id)).toEqual(["s1", "s2"]);
    expect(filterQueue(rows, "finalized").map((r) => r.student_id)).toEqual(["s3"]);
    expect(filterQueue(rows, "all")).toHaveLength(3);
    expect(suggestedScore(rows[0])).toBe(7);
    expect(suggestedScore(rosterRow({ state: "needs_manual_grading" }))).toBeNull();
  });
});

describe("QuickGrade", () => {
  it("hiện code + kết quả test, gợi ý điểm; Lưu & chốt tạo điểm rồi chốt và sang bài kế", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    expect(await screen.findByRole("heading", { name: "Đỗ Ngọc Hân" })).toBeTruthy();
    expect(await screen.findByText("int main() { return 0; }")).toBeTruthy();
    expect(screen.getByText("3 (ẩn)")).toBeTruthy();
    const score = screen.getByLabelText("Điểm (thang 10)") as HTMLInputElement;
    expect(score.value).toBe("7");
    expect(screen.getByRole("navigation", { name: "Hàng chờ chấm" })).toBeTruthy();

    fireEvent.change(score, { target: { value: "7,5" } });
    fireEvent.change(screen.getByLabelText("Nhận xét cho học viên"), { target: { value: "Thiếu n = 0" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu & chốt, sang bài kế" }));

    await waitFor(() =>
      expect(gradeService.createGrade).toHaveBeenCalledWith("c1", {
        student_id: "s1",
        grade_type: "assignment",
        title: "Bài tập: Two Pointers cơ bản",
        score: 7.5,
        max_score: 10,
        assignment_id: "a1",
        feedback: "Thiếu n = 0",
      })
    );
    await waitFor(() => expect(gradeService.updateGrade).toHaveBeenCalledWith("gNew", { is_final: true }));
    expect(await screen.findByRole("heading", { name: "Vũ Quang Huy" })).toBeTruthy();
    expect(screen.getByText("Đã lưu và chốt điểm 7,5 cho Đỗ Ngọc Hân.")).toBeTruthy();
  });

  it("điểm ngoài thang báo lỗi tại ô, không gọi API", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    const score = (await screen.findByLabelText("Điểm (thang 10)")) as HTMLInputElement;
    fireEvent.change(score, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu & chốt, sang bài kế" }));
    expect(await screen.findByText("Điểm phải từ 0 đến 10")).toBeTruthy();
    expect(gradeService.createGrade).not.toHaveBeenCalled();
  });

  it("phím J / K chuyển bài; ?student= mở thẳng học viên", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} initialStudentId="s2" />);
    expect(await screen.findByRole("heading", { name: "Vũ Quang Huy" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "k" });
    expect(await screen.findByRole("heading", { name: "Đỗ Ngọc Hân" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "j" });
    expect(await screen.findByRole("heading", { name: "Vũ Quang Huy" })).toBeTruthy();
  });
});
