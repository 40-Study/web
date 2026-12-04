/**
 * Q3-22: nút quay lại của trang quản lý lớp luôn nói "Khoá học của tôi" kể cả khi vào từ "Lớp học". Mặc định phải
 * về danh sách lớp; chỉ khi mở từ trang khoá học (?from=course) mới về khoá học. ?tab= chọn tab (link cũ ?tab=schedule vẫn mở
 * tab Lịch), đổi tab ghi lại vào URL. Bài tập và Bản ghi nằm trong tab của panel, không render dưới trang.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ search: "", courseId: undefined as string | undefined, panelTab: "", noClass: false, status: "active", teacherRole: undefined as string | undefined, replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ classId: "class-1" }),
  useSearchParams: () => new URLSearchParams(state.search),
  usePathname: () => "/teacher/classes/class-1",
  useRouter: () => ({ replace: state.replace }),
}));
vi.mock("@/hooks/queries/use-class-manage", () => ({
  useClassById: () => ({ data: state.noClass ? undefined : { id: "class-1", name: "Lớp React K5", course_id: state.courseId, status: state.status, teacher_role: state.teacherRole } }),
}));
// Panel có test riêng; ở đây chỉ kiểm cách trang nối prop: tab từ URL, link điểm danh, nội dung hai tab Bài tập/Bản ghi.
vi.mock("@/components/classes/class-manage-panel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/classes/class-manage-panel")>();
  return {
    ...actual,
    ClassManagePanel: (p: {
      tab?: string;
      onTabChange?: (t: string) => void;
      attendanceHref?: string;
      assignmentsTab?: React.ReactNode;
      recordingsTab?: React.ReactNode;
    }) => (
      <div data-testid="panel" data-tab={p.tab} data-attendance={p.attendanceHref}>
        <button onClick={() => p.onTabChange?.("students")}>đổi tab</button>
        {p.assignmentsTab}
        {p.recordingsTab}
      </div>
    ),
  };
});
// C3: danh sách bản ghi buổi live có test riêng; ở đây chỉ kiểm điều hướng của trang.
vi.mock("@/components/meet/class-live-recordings", () => ({ ClassLiveRecordings: () => null }));
vi.mock("@/components/classes/class-assignments-list", () => ({
  ClassAssignmentsList: (p: { hrefFor: (id: string) => string; emptyTitle?: string; emptyDescription?: React.ReactNode }) => (
    <>
      <a data-testid="assignments" href={p.hrefFor("a-1")} data-empty={p.emptyTitle}>
        bài tập
      </a>
      {p.emptyDescription}
    </>
  ),
}));

import TeacherClassManagePage from "./page";

beforeEach(() => {
  state.search = "";
  state.courseId = "course-9";
  state.noClass = false;
  state.status = "active";
  state.teacherRole = undefined;
  state.replace.mockClear();
});

describe("TeacherClassManagePage", () => {
  it("mặc định quay lại 'Lớp học của tôi' (/teacher/classes), không phải khoá học", () => {
    render(<TeacherClassManagePage />);
    const back = screen.getByRole("link", { name: /Lớp học của tôi/ });
    expect(back.getAttribute("href")).toBe("/teacher/classes");
    expect(screen.queryByText(/Khoá học của tôi/)).toBeNull();
    expect(screen.getByTestId("panel").getAttribute("data-tab")).toBe("overview");
  });

  it("mở từ trang khoá học (?from=course): quay về khoá học của lớp", () => {
    state.search = "from=course";
    render(<TeacherClassManagePage />);
    expect(screen.getByRole("link", { name: /Khoá học của lớp/ }).getAttribute("href")).toBe("/teacher/courses/course-9");
  });

  it("?from=course nhưng lớp không gắn khoá: vẫn về danh sách lớp", () => {
    state.search = "from=course";
    state.courseId = undefined;
    render(<TeacherClassManagePage />);
    expect(screen.getByRole("link", { name: /Lớp học của tôi/ }).getAttribute("href")).toBe("/teacher/classes");
  });

  // QA-B-08: trang lớp từng không có lối vào bài tập/bài nộp của lớp. Nay danh sách nằm trong tab Bài tập của panel.
  it("truyền danh sách bài tập vào tab của panel, mỗi bài dẫn tới trang bài nộp", () => {
    render(<TeacherClassManagePage />);
    expect(screen.getByTestId("assignments").getAttribute("href")).toBe("/teacher/assignments/a-1/submissions");
    // Câu báo rỗng viết cho giảng viên, không dùng câu mặc định của khu tổ chức.
    expect(screen.getByTestId("assignments").getAttribute("data-empty")).toBe("Chưa có bài tập nào cho lớp này.");
  });

  it("lối 'Quản lý bài tập' chọn sẵn khoá và lớp này (?courseId=&classId=)", () => {
    render(<TeacherClassManagePage />);
    expect(screen.getByRole("link", { name: "Quản lý bài tập" }).getAttribute("href")).toBe(
      "/teacher/assignments?courseId=course-9&classId=class-1"
    );
  });

  it("?tab=schedule (link cũ từ trang điểm danh) mở thẳng tab Lịch & buổi học", () => {
    state.search = "tab=schedule";
    render(<TeacherClassManagePage />);
    expect(screen.getByTestId("panel").getAttribute("data-tab")).toBe("schedule");
  });

  it.each([
    ["students", "students"],
    ["assignments", "assignments"],
    ["recordings", "recordings"],
    ["teachers", "teachers"],
    ["members", "students"], // giá trị cũ
    ["khong-co", "overview"],
  ])("?tab=%s mở tab %s", (param, expected) => {
    state.search = `tab=${param}`;
    render(<TeacherClassManagePage />);
    expect(screen.getByTestId("panel").getAttribute("data-tab")).toBe(expected);
  });

  it("đổi tab ghi ?tab= vào URL và giữ tham số khác (?from=course)", () => {
    state.search = "from=course";
    render(<TeacherClassManagePage />);
    fireEvent.click(screen.getByText("đổi tab"));
    expect(state.replace).toHaveBeenCalledWith("/teacher/classes/class-1?from=course&tab=students", { scroll: false });
  });
});

// Q6-T07: lớp không tồn tại chỉ có thẻ "Không tìm thấy lớp" (từ ClassManagePanel), không kèm nút Điểm danh sống tới
// /teacher/classes/<id lạ>/attendance hay danh sách bài tập của lớp đó.
describe("TeacherClassManagePage: lớp chưa tải được (Q6-T07)", () => {
  // Nút Điểm danh và danh sách bài tập giờ do panel dựng (chỉ khi lớp tải được); trang vẫn luôn có nút quay lại.
  // Ca "lớp 404 không có nút Điểm danh" kiểm ở class-manage-panel.test.tsx với panel thật.
  it("không có dữ liệu lớp -> vẫn có nút quay lại", () => {
    state.noClass = true;
    render(<TeacherClassManagePage />);
    expect(screen.getByRole("link", { name: /Lớp học của tôi/ })).toBeTruthy();
  });

  it("truyền link Điểm danh trỏ tới đúng lớp cho panel", () => {
    render(<TeacherClassManagePage />);
    expect(screen.getByTestId("panel").getAttribute("data-attendance")).toBe("/teacher/classes/class-1/attendance");
  });
});

const renderWithQuery = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TeacherClassManagePage />
    </QueryClientProvider>
  );

describe("nút Dạy ngay trên trang lớp", () => {
  it("hiện với lớp đang hoạt động và mở hộp thoại không cần chọn lớp", () => {
    renderWithQuery();
    fireEvent.click(screen.getByRole("button", { name: "Dạy ngay" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Lớp React K5")).toBeTruthy();
  });

  it("ẩn với lớp lưu trữ (chỉ đọc)", () => {
    state.status = "archived";
    renderWithQuery();
    expect(screen.queryByRole("button", { name: "Dạy ngay" })).toBeNull();
  });

  it("ẩn với người chỉ dạy thay (không mở được phòng của lớp)", () => {
    state.teacherRole = "substitute";
    renderWithQuery();
    expect(screen.queryByRole("button", { name: "Dạy ngay" })).toBeNull();
  });
});
