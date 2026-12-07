/**
 * Badge menu "Quản lý bài tập": số việc cá nhân (`badge_count` của GET /teacher/assignments/todo/count), chỉ hỏi API khi vai
 * đang dùng là giảng viên, làm mới mỗi 60 giây, ẩn khi 0.
 */
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";
import { useAuthStore } from "@/stores/auth.store";

vi.mock("@/services/assignment-manage.service", async (orig) => ({
  ...(await orig<typeof import("@/services/assignment-manage.service")>()),
  assignmentManageService: { getTodoCount: vi.fn() },
}));

vi.mock("@/services/conversation.service", async (orig) => ({
  ...(await orig<typeof import("@/services/conversation.service")>()),
  conversationService: { getUnreadCount: vi.fn() },
}));

import { conversationService } from "@/services/conversation.service";
import { assignmentManageService as svc } from "@/services/assignment-manage.service";
import { TODO_COUNT_REFETCH_MS } from "@/hooks/queries/use-assignment-manage";
import { AssignmentTodoNavBadge, TeacherMenuBadgeView } from "./teacher-nav-badges";
import { TEACHER_MENU_ITEMS } from "./teacher-menu";

const getTodoCount = vi.mocked(svc.getTodoCount);
const count = (badge_count: number) => ({
  scope: "me" as const,
  badge_count,
  pending_extensions: 1,
  awaiting_finalization: 1,
  overdue_missing: 1,
  stuck_submissions: 1,
  due_soon: 3,
  unpublished: 2,
});

beforeEach(() => getTodoCount.mockReset());
afterEach(() => useAuthStore.setState({ activeRole: null, roles: [] }));

describe("AssignmentTodoNavBadge", () => {
  it("giảng viên: hiện badge_count (không cộng sắp hạn / nháp)", async () => {
    useAuthStore.setState({ activeRole: "TEACHER", roles: [] });
    getTodoCount.mockResolvedValue(count(4));
    // Số nằm trong tên link menu ("Bài tập, 4 việc cần xử lý"); con số hiển thị ẩn với trình đọc màn hình.
    renderWithProviders(
      <a href="/teacher/assignments">
        Bài tập
        <AssignmentTodoNavBadge />
      </a>
    );
    expect(await screen.findByRole("link", { name: "Bài tập, 4 việc cần xử lý" })).toBeTruthy();
    expect(screen.getByTestId("assignment-todo-badge").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByTestId("assignment-todo-badge").textContent).toBe("4");
    expect(getTodoCount).toHaveBeenCalledWith("me");
  });

  it("trên 99 hiện 99+; bằng 0 thì ẩn", async () => {
    useAuthStore.setState({ activeRole: "TEACHER", roles: [] });
    getTodoCount.mockResolvedValue(count(120));
    const { unmount } = renderWithProviders(<AssignmentTodoNavBadge collapsed />);
    expect(await screen.findByText("99+")).toBeTruthy();
    unmount();
    getTodoCount.mockResolvedValue(count(0));
    renderWithProviders(<AssignmentTodoNavBadge />);
    await waitFor(() => expect(getTodoCount).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("assignment-todo-badge")).toBeNull();
  });

  it("vai khác giảng viên: không gọi API", async () => {
    useAuthStore.setState({ activeRole: "STUDENT", roles: [] });
    renderWithProviders(<AssignmentTodoNavBadge />);
    await new Promise((r) => setTimeout(r, 20));
    expect(getTodoCount).not.toHaveBeenCalled();
    expect(screen.queryByTestId("assignment-todo-badge")).toBeNull();
  });

  it("menu giảng viên gắn badge vào mục Quản lý bài tập; làm mới mỗi 60 giây", () => {
    expect(TEACHER_MENU_ITEMS.find((i) => i.href === "/teacher/assignments")?.badgeKey).toBe("assignment-todo");
    expect(TODO_COUNT_REFETCH_MS).toBe(60_000);
    const { container } = renderWithProviders(<TeacherMenuBadgeView />);
    expect(container.innerHTML).toBe("");
  });
});

describe("Badge menu Tin nhắn của giảng viên", () => {
  const getUnreadCount = vi.mocked(conversationService.getUnreadCount);

  it("mục Tin nhắn dùng badge messages và hiện tổng tin chưa đọc; 0 thì ẩn", async () => {
    expect(TEACHER_MENU_ITEMS.find((i) => i.href === "/messages")?.badgeKey).toBe("messages");
    getUnreadCount.mockResolvedValue({ total_unread: 7, conversations: [] });
    const { unmount } = renderWithProviders(<TeacherMenuBadgeView badge="messages" />);
    expect((await screen.findByTestId("messages-unread-badge")).textContent).toBe("7");
    unmount();
    getUnreadCount.mockResolvedValue({ total_unread: 0, conversations: [] });
    renderWithProviders(<TeacherMenuBadgeView badge="messages" collapsed />);
    await waitFor(() => expect(getUnreadCount).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("messages-unread-badge")).toBeNull();
  });
});
