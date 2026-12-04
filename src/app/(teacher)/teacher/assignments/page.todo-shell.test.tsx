/**
 * /teacher/assignments: mặc định "Việc cần làm"; tab / cách xem / phạm vi trên URL; link cũ `?courseId=` mở thẳng
 * Khoá → Lớp → Buổi; nút "Toàn tổ chức" chỉ hiện cho chủ tổ chức.
 */
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clickTab, renderWithProviders } from "@/test/utils";
import { useAuthStore } from "@/stores/auth.store";
import { todo } from "@/test/assignment-manage-fixtures";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  usePathname: () => "/teacher/assignments",
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
}));
vi.mock("./assignment-tree-view", () => ({ AssignmentTreeView: () => <p>Cây Khoá → Lớp → Buổi</p> }));
vi.mock("@/components/teacher-assignments/all-assignments-list", () => ({
  AllAssignmentsList: ({ scope }: { scope: string }) => <p>Danh sách ({scope})</p>,
}));
vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { getTodo: vi.fn(), getTodoCount: vi.fn() },
}));

import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import TeacherAssignmentsPage from "./page";

const m = vi.mocked(svc);

beforeEach(() => {
  vi.clearAllMocks();
  m.getTodo.mockResolvedValue(todo());
  m.getTodoCount.mockResolvedValue({ scope: "me", badge_count: 14, org_badge_count: 30, pending_extensions: 0, awaiting_finalization: 0, overdue_missing: 0, stuck_submissions: 0, due_soon: 0, unpublished: 0 });
  useAuthStore.setState({ activeRole: "TEACHER", roles: [], activeUnifiedRole: null });
});
afterEach(() => useAuthStore.setState({ activeRole: null, roles: [], activeUnifiedRole: null }));

describe("/teacher/assignments", () => {
  it("mặc định Việc cần làm, tab có số việc; đổi tab ghi URL", async () => {
    nav.search = "";
    renderWithProviders(<TeacherAssignmentsPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Bài tập" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Việc cần làm/ }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByLabelText("14 việc")).toBeTruthy();
    expect(await screen.findByText("Không còn việc cần làm.")).toBeTruthy();
    clickTab(screen.getByRole("tab", { name: "Tất cả bài tập" }));
    expect(nav.replace).toHaveBeenCalledWith("/teacher/assignments?tab=all", { scroll: false });
  });

  it("Tất cả bài tập: Danh sách mặc định, đổi sang Khoá → Lớp → Buổi qua URL", () => {
    nav.search = "tab=all";
    renderWithProviders(<TeacherAssignmentsPage />);
    expect(screen.getByText("Danh sách (me)")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Khoá → Lớp → Buổi" }));
    expect(nav.replace).toHaveBeenCalledWith("/teacher/assignments?tab=all&view=tree", { scroll: false });
  });

  it("link cũ ?courseId=&classId= mở thẳng Khoá → Lớp → Buổi", () => {
    nav.search = "courseId=c1&classId=k1";
    renderWithProviders(<TeacherAssignmentsPage />);
    expect(screen.getByText("Cây Khoá → Lớp → Buổi")).toBeTruthy();
  });

  it("link cũ rồi đổi tab / cách xem bằng tay: ghi giá trị tường minh, bỏ tham số link cũ (không bị khoá ở cây)", () => {
    nav.search = "courseId=c1&classId=k1&lessonId=l1";
    renderWithProviders(<TeacherAssignmentsPage />);
    clickTab(screen.getByRole("tab", { name: /Việc cần làm/ }));
    expect(nav.replace).toHaveBeenLastCalledWith("/teacher/assignments?tab=todo", { scroll: false });
    fireEvent.click(screen.getByRole("radio", { name: "Danh sách" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/teacher/assignments?tab=all&view=list", { scroll: false });
  });

  it("'Tạo bài tập' mở nơi tạo bài (Khoá → Lớp → Buổi)", () => {
    nav.search = "";
    renderWithProviders(<TeacherAssignmentsPage />);
    fireEvent.click(screen.getByRole("button", { name: "Tạo bài tập" }));
    expect(nav.replace).toHaveBeenCalledWith("/teacher/assignments?tab=all&view=tree", { scroll: false });
  });

  it("giảng viên thường không thấy 'Toàn tổ chức'; ?scope=org bị bỏ qua", async () => {
    nav.search = "scope=org";
    renderWithProviders(<TeacherAssignmentsPage />);
    expect(screen.queryByRole("radio", { name: "Toàn tổ chức" })).toBeNull();
    await screen.findByText("Không còn việc cần làm.");
    expect(m.getTodo).toHaveBeenCalledWith({ scope: "me" });
  });

  it("chủ tổ chức đang chọn: có 'Toàn tổ chức', scope=org gọi API theo tổ chức và hiện org_badge_count", async () => {
    useAuthStore.setState({
      activeRole: "TEACHER",
      activeUnifiedRole: { id: "r1", type: "organization", role_name: "TEACHER", organization_id: "o1", display_name: "Giảng viên" },
      roles: [{ id: "r2", type: "organization", role_name: "ORG_OWNER", organization_id: "o1", display_name: "Chủ tổ chức" }],
    });
    nav.search = "scope=org";
    renderWithProviders(<TeacherAssignmentsPage />);
    expect(screen.getByRole("radio", { name: "Toàn tổ chức" }).getAttribute("aria-checked")).toBe("true");
    await screen.findByText("Không còn việc cần làm.");
    expect(m.getTodo).toHaveBeenCalledWith({ scope: "org" });
    expect(m.getTodoCount).toHaveBeenCalledWith("org");
    expect(await screen.findByLabelText("30 việc")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Của tôi" }));
    expect(nav.replace).toHaveBeenCalledWith("/teacher/assignments", { scroll: false });
  });

  it("Khoá → Lớp → Buổi luôn là lớp của mình: ẩn nút phạm vi", () => {
    useAuthStore.setState({
      activeRole: "TEACHER",
      activeUnifiedRole: { id: "r1", type: "organization", role_name: "TEACHER", organization_id: "o1", display_name: "Giảng viên" },
      roles: [{ id: "r2", type: "organization", role_name: "ORG_OWNER", organization_id: "o1", display_name: "Chủ tổ chức" }],
    });
    nav.search = "tab=all&view=tree&scope=org";
    renderWithProviders(<TeacherAssignmentsPage />);
    expect(screen.getByText("Cây Khoá → Lớp → Buổi")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Toàn tổ chức" })).toBeNull();
  });
});
