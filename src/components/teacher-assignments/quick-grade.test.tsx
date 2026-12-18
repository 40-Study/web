/**
 * A4 Chấm nhanh: hàng chờ lấy từ roster theo đúng trạng thái đang lọc, code của từng bài nộp (GET /submissions/:id), điểm gợi
 * ý thang 10, "Lưu & chốt" (POST rồi chốt; có điểm thì PUT; giữ nguyên gợi ý thì finalize-grades), nhận xét không bị ghi đè,
 * phím J/K.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { roster, rosterRow } from "@/test/assignment-manage-fixtures";
import type { RosterRow } from "@/services/assignment-manage.service";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { getRoster: vi.fn(), finalizeGrades: vi.fn() },
}));
vi.mock("@/services/submission.service", () => ({ submissionService: { getById: vi.fn() } }));
vi.mock("@/services/assignment.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment.service")>()),
  assignmentService: { getById: vi.fn() },
}));
vi.mock("@/services/grade.service", () => ({
  gradeService: { createGrade: vi.fn(), updateGrade: vi.fn(), getStudentGrades: vi.fn() },
}));

import { toast } from "sonner";
import { assignmentManageService } from "@/services/assignment-manage.service";
import { submissionService } from "@/services/submission.service";
import { assignmentService } from "@/services/assignment.service";
import { gradeService } from "@/services/grade.service";
import { QuickGrade, suggestedScore } from "./quick-grade";

const assignment = { id: "a1", title: "Two Pointers cơ bản", type: "homework" as const, kind: "code" as const, status: "open" as const, class_id: "c1" };
const awaiting = [
  rosterRow({ student_id: "s1", student_name: "Đỗ Ngọc Hân" }),
  rosterRow({
    student_id: "s2",
    student_name: "Vũ Quang Huy",
    latest_submission: { ...rosterRow().latest_submission!, id: "sub2", score: 80, test_cases_passed: 8 },
  }),
];
const finalized = rosterRow({
  student_id: "s3",
  student_name: "Hoàng Minh Khôi",
  state: "finalized",
  latest_submission: { ...rosterRow().latest_submission!, id: "sub3", score: 80 },
  // Cột sổ điểm thang 100: 80/100 hiển thị là 8 (thang 10).
  grade: { id: "g3", score: 80, max_score: 100, is_final: true, auto_zero: false },
});
const counts = { awaiting_finalization: 2, needs_manual_grading: 0, finalized: 1, submitted: 3 };

function mockRoster(byState: Record<string, RosterRow[]>, c: Record<string, number> = counts) {
  vi.mocked(assignmentManageService.getRoster).mockImplementation(async (_id, params) => {
    const items = byState[params?.state ?? "all"] ?? [];
    return roster(items, { counts: c, total: items.length, page: 1, page_size: 50 });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRoster({ awaiting_finalization: awaiting, finalized: [finalized], submitted: [...awaiting, finalized] });
  vi.mocked(submissionService.getById).mockImplementation(async (id: string) => ({
    id,
    assignment_id: "a1",
    user_id: "s1",
    language: "cpp",
    code: `// code ${id}`,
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
  }) as never);
  vi.mocked(gradeService.createGrade).mockResolvedValue({ id: "gNew", max_score: 10 } as never);
  vi.mocked(gradeService.updateGrade).mockResolvedValue({ id: "gNew" } as never);
  vi.mocked(gradeService.getStudentGrades).mockResolvedValue([]);
  vi.mocked(assignmentManageService.finalizeGrades).mockResolvedValue({
    dry_run: false,
    items: [],
    finalized: 1,
    created: 1,
    kept_manual: 0,
    replaced_auto_zero: 0,
    skipped: [],
  });
});

const saveButton = () => screen.getByRole("button", { name: "Lưu & chốt, sang bài kế" });

describe("suggestedScore", () => {
  it("điểm máy chấm sang thang 10; bài chấm tay không gợi ý", () => {
    expect(suggestedScore(awaiting[0])).toBe(7);
    expect(suggestedScore(rosterRow({ latest_submission: { ...rosterRow().latest_submission!, score: 67 } }))).toBe(6.7);
    expect(suggestedScore(rosterRow({ state: "needs_manual_grading" }))).toBeNull();
  });

  it("bài tự luận đã chấm tay (chờ chốt, điểm máy chấm 0) không gợi ý", () => {
    const essay = rosterRow({ latest_submission: { ...rosterRow().latest_submission!, language: "text", score: 0 } });
    expect(essay.state).toBe("awaiting_finalization");
    expect(suggestedScore(essay)).toBeNull();
  });
});

describe("QuickGrade", () => {
  it("hàng chờ lấy roster theo trạng thái, số đếm từ counts, code từ GET /submissions/:id", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    expect(await screen.findByRole("heading", { name: "Đỗ Ngọc Hân" })).toBeTruthy();
    expect(assignmentManageService.getRoster).toHaveBeenCalledWith("a1", { state: "awaiting_finalization", page: 1, page_size: 50 });
    expect(await screen.findByText("// code sub1")).toBeTruthy();
    expect(submissionService.getById).toHaveBeenCalledWith("sub1");
    expect(screen.getByText("3 (ẩn)")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Lọc hàng chờ" }).textContent).toContain("Chờ chốt (2)");
    // Không cướp tiêu điểm lúc mới mở trang.
    expect(document.activeElement).not.toBe(screen.getByRole("heading", { name: "Đỗ Ngọc Hân" }));
  });

  it("sửa điểm: POST tạo điểm rồi chốt, sang bài kế", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    const score = (await screen.findByLabelText("Điểm (thang 10)")) as HTMLInputElement;
    expect(score.value).toBe("7");
    fireEvent.change(score, { target: { value: "7,5" } });
    fireEvent.change(screen.getByLabelText("Nhận xét cho học viên"), { target: { value: "Thiếu n = 0" } });
    fireEvent.click(saveButton());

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
    expect(screen.getByText("Đã lưu và chốt điểm 7,5/10 cho Đỗ Ngọc Hân.")).toBeTruthy();
  });

  it("giữ nguyên điểm gợi ý, không nhận xét: chốt qua finalize-grades cho đúng học viên", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    await screen.findByLabelText("Điểm (thang 10)");
    fireEvent.click(saveButton());
    await waitFor(() =>
      expect(assignmentManageService.finalizeGrades).toHaveBeenCalledWith("a1", { mode: "auto_graded", student_ids: ["s1"], dry_run: false })
    );
    expect(gradeService.createGrade).not.toHaveBeenCalled();
  });

  it("đã có điểm (gradeId): PUT đổi điểm về thang của cột, không gửi nhận xét không đổi (đổ sẵn nhận xét đã lưu)", async () => {
    vi.mocked(gradeService.getStudentGrades).mockResolvedValue([{ id: "g3", assignment_id: "a1", feedback: "Bài làm tốt." }] as never);
    renderWithProviders(<QuickGrade assignment={assignment} initialStudentId="s3" />);
    expect(await screen.findByRole("heading", { name: "Hoàng Minh Khôi" })).toBeTruthy();
    const score = screen.getByLabelText("Điểm (thang 10)") as HTMLInputElement;
    expect(score.value).toBe("8");
    const feedback = screen.getByLabelText("Nhận xét cho học viên") as HTMLTextAreaElement;
    await waitFor(() => expect(feedback.value).toBe("Bài làm tốt."));
    expect(gradeService.getStudentGrades).toHaveBeenCalledWith("c1", "s3");

    fireEvent.change(score, { target: { value: "9" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(gradeService.updateGrade).toHaveBeenCalledWith("g3", { score: 90, is_final: true }));
    expect(gradeService.createGrade).not.toHaveBeenCalled();
  });

  it("POST được nhưng chốt lỗi: lưu lại thì PUT vào điểm vừa tạo, không POST lần nữa", async () => {
    vi.mocked(gradeService.updateGrade).mockRejectedValueOnce(new Error("mạng lỗi"));
    renderWithProviders(<QuickGrade assignment={assignment} />);
    const score = (await screen.findByLabelText("Điểm (thang 10)")) as HTMLInputElement;
    fireEvent.change(score, { target: { value: "7,5" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(gradeService.createGrade).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "Đỗ Ngọc Hân" })).toBeTruthy();

    fireEvent.click(saveButton());
    await waitFor(() => expect(gradeService.updateGrade).toHaveBeenLastCalledWith("gNew", { score: 7.5, is_final: true }));
    expect(gradeService.createGrade).toHaveBeenCalledTimes(1);
  });

  it("điểm ngoài thang báo lỗi tại ô, không gọi API", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    const score = (await screen.findByLabelText("Điểm (thang 10)")) as HTMLInputElement;
    fireEvent.change(score, { target: { value: "12" } });
    fireEvent.click(saveButton());
    expect(await screen.findByText("Điểm phải từ 0 đến 10")).toBeTruthy();
    expect(gradeService.createGrade).not.toHaveBeenCalled();
  });

  it("hết bài chờ chốt mà còn bài tự luận cần chấm tay: tự chuyển sang hàng chờ chấm tay", async () => {
    const essay = rosterRow({ student_id: "s9", student_name: "Lê Thu Trang", state: "needs_manual_grading" });
    mockRoster({ awaiting_finalization: [], needs_manual_grading: [essay] }, { awaiting_finalization: 0, needs_manual_grading: 1 });
    renderWithProviders(<QuickGrade assignment={assignment} />);
    expect(await screen.findByRole("heading", { name: "Lê Thu Trang" })).toBeTruthy();
    expect((screen.getByLabelText("Điểm (thang 10)") as HTMLInputElement).value).toBe("");
  });

  it("bài tự luận đã chấm tay (chờ chốt): ghi chú chấm tay thay cho 'Máy chấm gợi ý: 0', ô điểm lấy từ điểm đã nhập", async () => {
    const essay = rosterRow({
      student_id: "s9",
      student_name: "Lê Thu Trang",
      latest_submission: { ...rosterRow().latest_submission!, id: "subE", language: "text", score: 0, test_cases_passed: 0, total_test_cases: 0 },
      grade: { id: "gE", score: 8, max_score: 10, is_final: false, auto_zero: false },
    });
    mockRoster({ awaiting_finalization: [essay] }, { awaiting_finalization: 1, needs_manual_grading: 0, finalized: 0, submitted: 1 });
    renderWithProviders(<QuickGrade assignment={{ ...assignment, kind: "essay" }} />);
    expect(await screen.findByRole("heading", { name: "Lê Thu Trang" })).toBeTruthy();
    expect(screen.getByText("Bài cần chấm tay, không có điểm máy chấm.")).toBeTruthy();
    expect(screen.queryByText(/Máy chấm gợi ý/)).toBeNull();
    expect((screen.getByLabelText("Điểm (thang 10)") as HTMLInputElement).value).toBe("8");
  });

  it("phím J / K chuyển bài; bỏ qua khi đang ở danh sách chọn; Ctrl+Enter chỉ khi tiêu điểm trong khung chấm", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} initialStudentId="s2" />);
    expect(await screen.findByRole("heading", { name: "Vũ Quang Huy" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "k" });
    expect(await screen.findByRole("heading", { name: "Đỗ Ngọc Hân" })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Lọc hàng chờ" }), { key: "j" });
    expect(screen.getByRole("heading", { name: "Đỗ Ngọc Hân" })).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "j" });
    expect(await screen.findByRole("heading", { name: "Vũ Quang Huy" })).toBeTruthy();

    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true });
    expect(assignmentManageService.finalizeGrades).not.toHaveBeenCalled();
    expect(gradeService.createGrade).not.toHaveBeenCalled();
  });
});

describe("QuickGrade — bài trắc nghiệm", () => {
  const quizAssignment = { ...assignment, kind: "multiple_choice" as const };
  const quizRow = rosterRow({
    student_id: "q1",
    student_name: "Phạm Gia Bảo",
    latest_submission: { ...rosterRow().latest_submission!, id: "subQ", language: "json", verdict: "wrong_answer", score: 50, test_cases_passed: 1, total_test_cases: 2 },
  });

  beforeEach(() => {
    mockRoster({ awaiting_finalization: [quizRow] }, { awaiting_finalization: 1, needs_manual_grading: 0, finalized: 0, submitted: 1 });
    vi.mocked(submissionService.getById).mockResolvedValue({
      id: "subQ",
      assignment_id: "a1",
      user_id: "q1",
      language: "json",
      code: '{"answers":[0,1],"correct":1,"score":50,"total":2}',
      verdict: "wrong_answer",
      score: 50,
      test_cases_passed: 1,
      total_test_cases: 2,
      created_at: "2026-12-04T01:40:00Z",
    } as never);
    vi.mocked(assignmentService.getById).mockResolvedValue({
      id: "a1",
      starter_code: JSON.stringify({
        type: "multiple_choice",
        questions: [
          { question: "1 + 1?", answers: ["1", "2", "3", "4"], correctIndex: 1 },
          { question: "Thủ đô?", answers: ["Huế", "Hà Nội", "Đà Nẵng", "Cần Thơ"], correctIndex: 1 },
        ],
      }),
    } as never);
  });

  it("hiện từng câu với đáp án đã chọn và đúng / sai, không hiện JSON thô", async () => {
    renderWithProviders(<QuickGrade assignment={quizAssignment} />);
    const review = await screen.findByTestId("quiz-submission-review");
    await waitFor(() => expect(review.textContent).toContain("Câu 1: 1 + 1?"));
    expect(review.textContent).toContain("Học viên chọn: A. 1");
    expect(review.textContent).toContain("Đáp án đúng: B. 2");
    expect(review.textContent).toContain("Câu 2: Thủ đô?");
    expect(review.textContent).toContain("Học viên chọn: B. Hà Nội");
    expect(screen.getAllByText("Sai")).toHaveLength(1);
    expect(screen.getAllByText("Đúng")).toHaveLength(1);
    expect(screen.queryByText(/"answers"/)).toBeNull();
    expect(assignmentService.getById).toHaveBeenCalledWith("a1");
  });

  it("dùng thuật ngữ trắc nghiệm: số câu đúng, điểm tự động; không nói test / máy chấm", async () => {
    renderWithProviders(<QuickGrade assignment={quizAssignment} />);
    expect((await screen.findByTestId("quick-grade-quiz-result")).textContent).toBe("Kết quả trắc nghiệm: 1/2 câu đúng · điểm tự động 5/10");
    expect(screen.queryByText(/Kết quả test/)).toBeNull();
    expect(screen.queryByText(/máy chấm/i)).toBeNull();
    expect(screen.getByText(/Điểm trắc nghiệm gợi ý: 5/)).toBeTruthy();
  });
});

describe("QuickGrade — bài code không đổi khi có hỗ trợ trắc nghiệm", () => {
  it("bài code giữ nguyên: không tải đề, vẫn hiện kết quả test", async () => {
    renderWithProviders(<QuickGrade assignment={assignment} />);
    expect(await screen.findByText("// code sub1")).toBeTruthy();
    expect(screen.getByText(/Kết quả test/)).toBeTruthy();
    expect(screen.queryByTestId("quiz-submission-review")).toBeNull();
    expect(assignmentService.getById).not.toHaveBeenCalled();
  });
});
