/** B3 "Hồ sơ học viên": tab bàn phím, tải theo tab, bài tập chỉ xem có liên kết, điểm danh kèm đơn xin nghỉ, 404. */
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { BusinessApiError } from "@/services/business-request";
import type { StudentProfileOverview } from "@/services/student-insight.service";
import { CLASS_A, makeAlert, makeRow } from "./test-fixtures";

const svc = vi.hoisted(() => ({
  getProfile: vi.fn(),
  getAssignments: vi.fn(),
  getAttendance: vi.fn(),
  getGrades: vi.fn(),
  getProgress: vi.fn(),
  getEvaluations: vi.fn(),
  dismissAlert: vi.fn(),
  listAlerts: vi.fn(),
}));
const getMyStudents = vi.hoisted(() => vi.fn());
vi.mock("@/services/teacher.service", () => ({ teacherService: { getMyStudents } }));
vi.mock("@/components/chat/message-user-button", () => ({
  MessageUserButton: ({ name }: { name: string }) => <span>Nhắn tin cho {name}</span>,
}));

vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, ...svc } };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// eslint-disable-next-line import/first
import { StudentProfileView } from "./student-profile-view";

const overview: StudentProfileOverview = {
  student: { id: "s1", name: "Trần Hải Long", user_name: "hailong" },
  classes: [
    {
      class: CLASS_A,
      class_status: "active",
      enrolled_at: "2026-09-02T00:00:00+07:00",
      metrics: makeRow().metrics,
      alert_level: "high",
      open_alerts: [makeAlert({ id: "a1" }), makeAlert({ id: "a2", signal: "inactive", reason: "7 ngày chưa vào học." })],
    },
  ],
  streak: {
    current_streak: 0,
    longest_streak: 9,
    last_active_date: "2026-11-27",
    inactive_days: 7,
    active_today: false,
    at_risk: false,
    reminder_stage: "strong",
    last_7_days: [],
    activities: [],
  },
  parents: [{ id: "p1", name: "Trần Văn Hùng", relationship: "parent" }],
  has_parent: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  getMyStudents.mockResolvedValue([
    { id: "s1", name: "Trần Hải Long", student_id: "HS-1042", parent_name: "Trần Văn Hùng", parent_phone: "0901234567", class_id: CLASS_A.id, class_name: "K11-B", course_name: "C++", status: "active", enrolled_at: "" },
    { id: "s9", name: "Lê Khoá Riêng", student_id: "HS-9", parent_name: "Lê Văn A", parent_phone: "0911", course_name: "Python", status: "active", enrolled_at: "" },
  ]);
  svc.getProfile.mockResolvedValue(overview);
  svc.getAssignments.mockResolvedValue({
    items: [
      {
        assignment_id: "as1",
        title: "Đệ quy cơ bản",
        type: "homework",
        class: CLASS_A,
        deadline: "2026-12-02T16:59:00Z",
        status: "missed",
        submissions: 0,
        best_score: null,
        last_submitted_at: null,
        last_verdict: null,
      },
    ],
    total: 1,
    page: 1,
    page_size: 20,
  });
  svc.getAttendance.mockResolvedValue({
    summary: { ...makeRow().metrics, attended_sessions: 8, absent_sessions: 4, excused_sessions: 1 },
    items: [
      {
        session_id: "se1",
        session_number: 9,
        topic: "Mảng 2 chiều",
        date: "2026-11-21",
        start_time: "18:00",
        end_time: "19:30",
        session_status: "completed",
        class: CLASS_A,
        attendance: "excused",
        late_minutes: 0,
        absence_requests: [
          {
            id: "ar1",
            status: "approved",
            reason: "Cháu đi khám răng",
            requester_role: "PARENT",
            created_at: "2026-11-20T21:05:00+07:00",
          },
        ],
      },
    ],
    total: 1,
    page: 1,
    page_size: 20,
  });
});

describe("StudentProfileView", () => {
  it("đầu hồ sơ: tên, phụ huynh đã liên kết, cảnh báo đang mở, liên kết ngưỡng riêng; tab Tổng quan mặc định", async () => {
    renderWithQuery(<StudentProfileView studentId="s1" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Trần Hải Long" })).toBeTruthy();
    expect(screen.getByText(/Phụ huynh: Trần Văn Hùng \(đã liên kết\)/)).toBeTruthy();
    expect(screen.getByText(/Cảnh báo mức Cao/)).toBeTruthy();
    expect(screen.getByText(/7 ngày chưa vào học/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ngưỡng riêng cho học viên này" }).getAttribute("href")).toBe(
      `/teacher/students/thresholds?class_id=${CLASS_A.id}&student_id=s1`
    );
    expect(screen.getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("62,5%")).toBeTruthy();
    expect(screen.getByText("chuỗi học · dài nhất 9")).toBeTruthy();
    // Tab khác chưa tải dữ liệu tới khi được mở.
    expect(svc.getAssignments).not.toHaveBeenCalled();
  });

  it("tab Bài tập (chỉ xem): trạng thái quá hạn, liên kết sang trang Bài tập", async () => {
    const user = userEvent.setup();
    renderWithQuery(<StudentProfileView studentId="s1" />);
    await user.click(await screen.findByRole("tab", { name: "Bài tập" }));
    expect(await screen.findByText("Quá hạn, chưa nộp")).toBeTruthy();
    expect(svc.getAssignments).toHaveBeenCalledWith("s1", { page: 1, page_size: 20 });
    expect(screen.getByRole("link", { name: "Mở bài Đệ quy cơ bản trong Bài tập" }).getAttribute("href")).toBe(
      "/teacher/assignments/as1"
    );
  });

  it("tab chuyển bằng phím mũi tên; Điểm danh hiện vắng có phép và đơn xin nghỉ", async () => {
    const user = userEvent.setup();
    renderWithQuery(<StudentProfileView studentId="s1" />);
    const overviewTab = await screen.findByRole("tab", { name: "Tổng quan" });
    overviewTab.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Điểm danh" }).getAttribute("aria-selected")).toBe("true"));

    const panel = await screen.findByRole("tabpanel");
    expect(await within(panel).findByText("Vắng có phép")).toBeTruthy();
    expect(within(panel).getByRole("list", { name: "Tổng hợp điểm danh" }).textContent).toContain("1 vắng có phép");
    const requests = within(panel).getByRole("heading", { name: "Đơn xin nghỉ" }).closest("section") as HTMLElement;
    expect(requests.textContent).toContain("“Cháu đi khám răng” · Đã cho phép");
    expect(requests.textContent).toContain("phụ huynh gửi 20/11/2026 21:05");
  });

  it("gỡ cảnh báo từ hồ sơ: tải lại và gỡ mọi cảnh báo mở của học viên trong lớp", async () => {
    svc.listAlerts.mockResolvedValue({ items: [makeAlert({ id: "a1" }), makeAlert({ id: "a2" })], total: 2, page: 1, page_size: 100 });
    svc.dismissAlert.mockResolvedValue(makeAlert({ status: "dismissed" }));
    const user = userEvent.setup();
    renderWithQuery(<StudentProfileView studentId="s1" />);
    await user.click(await screen.findByRole("button", { name: `Gỡ cảnh báo lớp ${CLASS_A.name}` }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Gỡ cảnh báo" }));
    await waitFor(() => expect(svc.dismissAlert).toHaveBeenCalledTimes(2));
    expect(svc.listAlerts).toHaveBeenCalledWith({ student_id: "s1", class_id: CLASS_A.id, status: "open", page_size: 100 });
    expect(svc.dismissAlert).toHaveBeenCalledWith("a1", "");
  });

  it("đầu hồ sơ: mã HS, trạng thái ghi danh, SĐT phụ huynh là liên kết tel:", async () => {
    renderWithQuery(<StudentProfileView studentId="s1" />);
    expect(await screen.findByText("Mã HS: HS-1042")).toBeTruthy();
    expect(screen.getByText("Đang học")).toBeTruthy();
    expect(screen.getByRole("link", { name: "0901234567" }).getAttribute("href")).toBe("tel:0901234567");
  });

  it("404 nhưng học viên chỉ ghi danh khoá (chưa xếp lớp): hồ sơ cơ bản thay vì Không tìm thấy", async () => {
    svc.getProfile.mockRejectedValue(new BusinessApiError(404, "ERR_NOT_FOUND", "Không tìm thấy học viên."));
    renderWithQuery(<StudentProfileView studentId="s9" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Lê Khoá Riêng" })).toBeTruthy();
    expect(screen.getByText("Mã HS: HS-9")).toBeTruthy();
    expect(screen.getByRole("link", { name: "0911" }).getAttribute("href")).toBe("tel:0911");
    expect(screen.getByText("Chưa xếp lớp")).toBeTruthy();
    expect(screen.getByText("Python")).toBeTruthy();
    expect(screen.getByText("Nhắn tin cho Lê Khoá Riêng")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Không tìm thấy học viên" })).toBeNull();
  });

  it("404 (ngoài phạm vi): trang Không tìm thấy trong khung giảng viên", async () => {
    svc.getProfile.mockRejectedValue(new BusinessApiError(404, "ERR_NOT_FOUND", "Không tìm thấy học viên."));
    renderWithQuery(<StudentProfileView studentId="x" />);
    expect(await screen.findByRole("heading", { name: "Không tìm thấy học viên" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Về danh sách học viên" }).getAttribute("href")).toBe("/teacher/students?view=list");
  });
});
