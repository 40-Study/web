/**
 * QA 260927 M-19/S-P1-4/H8 — sidebar menu data-driven theo role.
 *
 * Proves: phụ huynh KHÔNG thấy Nhóm/Xu/Bạn bè/AI Chat (nhưng thấy Cuộc thi), học sinh vẫn
 * thấy đủ; "Gia đình" đổi nhãn "Con của tôi" khi xem bằng vai phụ huynh; "Trợ lý AI" (G1, 29/11)
 * chỉ học sinh thấy. "Bạn bè" (plans/260930-groups-friends Q1) CHỈ học sinh thấy, kèm badge lời mời chờ.
 *
 * Dự án chưa cài `@testing-library/jest-dom` (không có trong `vitest.setup.ts`),
 * nên dùng thẳng `queryByText`/`getByText` trả về `null` hay `HTMLElement`
 * thay vì matcher `toBeInTheDocument()`.
 */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./sidebar";
import { useAuthStore } from "@/stores/auth.store";
import { DEFAULT_CLOSED_GROUPS, useSidebarStore } from "@/stores/sidebar.store";

// Badge lời mời đọc /friends/summary qua React Query; sidebar test không dựng QueryClientProvider.
const summary = vi.hoisted(() => ({ incoming: 0, enabledCalls: [] as unknown[] }));
// Badge "Bài tập" và chấm live đọc API qua React Query; test này không dựng QueryClientProvider.
const navBadges = vi.hoisted(() => ({ due: 0, live: false, enabledCalls: [] as boolean[] }));
// Badge "Quản lý bài tập" (backend #251) gọi react-query; test menu không dựng QueryClient.
vi.mock("@/hooks/queries/use-assignment-manage", () => ({
  useIsTeacherRole: () => false,
  useTeacherTodoCount: () => ({ data: undefined }),
}));
vi.mock("@/hooks/queries/use-student-nav-badges", () => ({
  useDueAssignmentCount: (enabled: boolean) => (navBadges.enabledCalls.push(enabled), enabled ? navBadges.due : 0),
  useHasLiveSessionNow: (enabled: boolean) => enabled && navBadges.live,
}));

// Badge "Tin nhắn" đọc /messages/unread qua React Query (use-conversations).
const unread = vi.hoisted(() => ({ total: 0 }));
vi.mock("@/hooks/queries/use-conversations", () => ({
  useUnreadCount: () => ({ data: { total_unread: unread.total, conversations: [] } }),
}));

vi.mock("@/hooks/queries/use-friends", () => ({
  useFriendSummary: (enabled?: boolean) => (summary.enabledCalls.push(enabled), { data: { friends_count: 0, incoming_requests: summary.incoming, outgoing_requests: 0 } }),
}));

function setRole(role: string | null, isAuthenticated: boolean) {
  useAuthStore.setState({ isAuthenticated, activeRole: role });
}

describe("Sidebar — menu data-driven theo role", () => {
  beforeEach(() => {
    summary.incoming = 0;
    unread.total = 0;
    summary.enabledCalls.length = 0;
    navBadges.enabledCalls.length = 0;
    // Các ca về quy tắc vai cần thấy đủ mục: mở mọi nhóm (ca thu/mở nhóm ở describe riêng bên dưới).
    useSidebarStore.setState({ isCollapsed: false, closedGroups: [] });
  });
  afterEach(() => {
    useAuthStore.setState({ isAuthenticated: false, activeRole: null });
  });

  it("phụ huynh: ẩn Nhóm/Xu/Bạn bè/AI Chat, nhãn Gia đình -> Con của tôi", () => {
    setRole("PARENT", true);
    render(<Sidebar />);

    expect(screen.getByText("Con của tôi")).toBeTruthy();
    expect(screen.queryByText("Gia đình")).toBeNull();
    expect(screen.queryByText("Nhóm")).toBeNull();
    expect(screen.queryByText("Xu")).toBeNull();
    expect(screen.queryByText("Bạn bè")).toBeNull();
    expect(screen.queryByText("AI Chat")).toBeNull();
    // Vẫn giữ những mục dùng chung
    expect(screen.getByText("Tin nhắn")).toBeTruthy();
    expect(screen.getByText("Trang chủ")).toBeTruthy();
    expect(screen.getByText("Khám phá")).toBeTruthy();
  });

  it("phụ huynh: THẤY Cuộc thi (xem chỉ đọc, contract cuộc thi §7)", () => {
    setRole("PARENT", true);
    render(<Sidebar />);

    expect(screen.getByText("Cuộc thi")).toBeTruthy();
  });

  it("học sinh: thấy Cuộc thi/Nhóm/Xu/Bạn bè và Trợ lý AI", () => {
    setRole("STUDENT", true);
    render(<Sidebar />);

    expect(screen.getByText("Gia đình")).toBeTruthy();
    expect(screen.queryByText("Con của tôi")).toBeNull();
    expect(screen.getByText("Cuộc thi")).toBeTruthy();
    expect(screen.getByText("Nhóm")).toBeTruthy();
    expect(screen.getByText("Xu")).toBeTruthy();
    // Bạn bè đã có backend thật: mục quay lại cho học sinh, trỏ /friends.
    expect(screen.getByText("Bạn bè")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Bạn bè/ }).getAttribute("href")).toBe("/friends");
    // G1 (29/11): AI giữ nguyên, mục trợ lý quay lại cho học viên.
    expect(screen.getByRole("link", { name: /Trợ lý AI/ }).getAttribute("href")).toBe("/ai-chat");
  });

  it("chỉ học viên có mục Trợ lý AI (phụ huynh, giảng viên, khách, admin không)", () => {
    for (const [role, authed] of [["PARENT", true], ["TEACHER", true], [null, false], ["ADMIN", true]] as const) {
      setRole(role, authed);
      const r = render(<Sidebar />);
      expect(screen.queryByText("Trợ lý AI")).toBeNull();
      r.unmount();
    }
  });

  it("học sinh: có mục Điểm của tôi -> /my-grades; vai khác không có", () => {
    setRole("STUDENT", true);
    const { unmount } = render(<Sidebar />);
    expect(screen.getByRole("link", { name: /Điểm của tôi/ }).getAttribute("href")).toBe("/my-grades");
    unmount();

    for (const [role, authed] of [["PARENT", true], ["TEACHER", true], [null, false], ["ADMIN", true]] as const) {
      setRole(role, authed);
      const r = render(<Sidebar />);
      expect(screen.queryByText("Điểm của tôi")).toBeNull();
      r.unmount();
    }
  });

  // A-08: học viên trước đây không có đường nào vào danh sách buổi livestream.
  it("học sinh: có mục Livestream -> /livestream; phụ huynh, giảng viên, khách, admin không có", () => {
    setRole("STUDENT", true);
    const { unmount } = render(<Sidebar />);
    expect(screen.getByRole("link", { name: /Livestream/ }).getAttribute("href")).toBe("/livestream");
    unmount();

    for (const [role, authed] of [["PARENT", true], ["TEACHER", true], [null, false], ["ADMIN", true]] as const) {
      setRole(role, authed);
      const r = render(<Sidebar />);
      expect(screen.queryByText("Livestream")).toBeNull();
      r.unmount();
    }
  });

  it("học sinh: badge hiện số lời mời kết bạn đang chờ, ẩn khi không có", () => {
    setRole("STUDENT", true);
    const { unmount } = render(<Sidebar />);
    expect(screen.queryByRole("status")).toBeNull();
    unmount();

    summary.incoming = 3;
    render(<Sidebar />);
    expect(screen.getByRole("status", { name: "3 lời mời kết bạn mới" })).toBeTruthy();
  });

  it("mọi vai KHÁC học sinh không thấy Bạn bè (khách, admin)", () => {
    for (const [role, authed] of [[null, false], ["ADMIN", true]] as const) {
      setRole(role, authed);
      const { unmount } = render(<Sidebar />);
      expect(screen.queryByText("Bạn bè")).toBeNull();
      unmount();
    }
  });

  it("TEACHER: ẩn Bạn bè và KHÔNG gọi /friends/summary (query bị tắt)", () => {
    summary.incoming = 3;
    setRole("TEACHER", true);
    render(<Sidebar />);

    expect(screen.queryByText("Bạn bè")).toBeNull();
    expect(screen.queryByRole("status", { name: /lời mời kết bạn/ })).toBeNull();
    expect(summary.enabledCalls.every((e) => e === false)).toBe(true);
  });

  // B-11: giảng viên ghé /messages, /notifications, /settings trước đây thấy menu học viên, không có đường về /teacher.
  it("TEACHER ở khung dùng chung: thấy menu giảng viên (có Tin nhắn), không có menu học viên", () => {
    setRole("TEACHER", true);
    render(<Sidebar />);

    expect(screen.getByRole("link", { name: /Lịch giảng dạy/ }).getAttribute("href")).toBe("/teacher/schedule");
    expect(screen.getByRole("link", { name: /Quản lý khoá học/ }).getAttribute("href")).toBe("/teacher/courses");
    expect(screen.getByRole("link", { name: /Tin nhắn/ }).getAttribute("href")).toBe("/messages");
    // Q2-06: lớp học có mục menu riêng thay vì chỉ vào được từ chi tiết khoá học.
    expect(screen.getByRole("link", { name: /Lớp học/ }).getAttribute("href")).toBe("/teacher/classes");
    for (const studentOnly of ["Khám phá", "Khoá học của tôi", "Nhóm", "Xu", "Gia đình", "Thành tích", "Chứng chỉ"]) {
      expect(screen.queryByText(studentOnly)).toBeNull();
    }
  });

  it("STUDENT có vai phụ (PARENT/TEACHER_APPLICANT/ORG_OWNER): vẫn thấy Bạn bè, query bật", () => {
    useAuthStore.setState({
      isAuthenticated: true,
      activeRole: "STUDENT",
      roles: [{ role_name: "STUDENT" }, { role_name: "PARENT" }, { role_name: "TEACHER_APPLICANT" }, { role_name: "ORG_OWNER" }] as never,
    });
    render(<Sidebar />);

    expect(screen.getByRole("link", { name: /Bạn bè/ }).getAttribute("href")).toBe("/friends");
    expect(summary.enabledCalls).toContain(true);
    useAuthStore.setState({ roles: [] });
  });

  // Q6 #130 M1: menu đọc cùng vai đã quy đổi với route guard; vai tuỳ biến của tổ chức không được làm mất mục học viên-only.
  it("vai tuỳ biến của tổ chức (QA3_STUDENT) có vai STUDENT hệ thống: vẫn thấy mục học viên-only", () => {
    useAuthStore.setState({
      isAuthenticated: true,
      activeRole: "QA3_STUDENT",
      roles: [{ role_name: "STUDENT", type: "system" }, { role_name: "QA3_STUDENT", type: "organization" }] as never,
    });
    render(<Sidebar />);
    expect(screen.getByRole("link", { name: /Chứng chỉ/ })).toBeTruthy();
    useAuthStore.setState({ roles: [] });
  });

  it("SYSTEM_ADMIN: ẩn Bạn bè", () => {
    setRole("SYSTEM_ADMIN", true);
    render(<Sidebar />);
    expect(screen.queryByText("Bạn bè")).toBeNull();
  });

  it("khách chưa đăng nhập: chỉ thấy mục public, không có Gia đình/Tin nhắn", () => {
    setRole(null, false);
    render(<Sidebar />);

    expect(screen.getByText("Trang chủ")).toBeTruthy();
    expect(screen.getByText("Khám phá")).toBeTruthy();
    expect(screen.getByText("Cuộc thi")).toBeTruthy();
    expect(screen.queryByText("Gia đình")).toBeNull();
    expect(screen.queryByText("Con của tôi")).toBeNull();
    expect(screen.queryByText("Tin nhắn")).toBeNull();
  });

  it("học sinh: menu chia 3 nhóm Học tập / Giao lưu / Khác; Bài tập nằm trong Học tập kèm số bài cần làm", () => {
    setRole("STUDENT", true);
    navBadges.due = 4;
    render(<Sidebar />);
    const groups = screen.getAllByRole("group");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual(["Học tập", "Giao lưu", "Khác"]);
    const hrefs = (i: number) => within(groups[i]).getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(hrefs(0)).toEqual(["/home", "/my-courses", "/my-classes", "/my-assignments", "/schedule", "/livestream", "/my-grades", "/my-evaluations", "/my-attendance", "/my-absence-requests", "/certificates"]);
    expect(hrefs(1)).toEqual(["/contests", "/messages", "/groups", "/friends", "/discussions", "/leaderboard"]);
    expect(hrefs(2)).toEqual(["/courses", "/ai-chat", "/coins", "/achievements", "/settings/family"]);
    const assignments = within(groups[0]).getByRole("link", { name: /Bài tập/ });
    expect(within(assignments).getByRole("status", { name: "4 bài tập cần làm" })).toBeTruthy();
    navBadges.due = 0;
  });

  it.each(["STUDENT", "PARENT"])("%s: mục Tin nhắn hiện số tin chưa đọc, không có tin thì không hiện badge", (role) => {
    setRole(role, true);
    unread.total = 3;
    const { unmount } = render(<Sidebar />);
    const link = screen.getByRole("link", { name: /Tin nhắn/ });
    expect(within(link).getByTestId("messages-unread-badge").textContent).toBe("3");
    expect(link.textContent).toContain("3 tin nhắn chưa đọc");
    unmount();
    unread.total = 0;
    render(<Sidebar />);
    expect(screen.queryByTestId("messages-unread-badge")).toBeNull();
  });

  it("badge Bài tập chỉ hỏi API khi vai thật là học viên", () => {
    setRole("PARENT", true);
    render(<Sidebar />);
    expect(navBadges.enabledCalls.every((enabled) => !enabled)).toBe(true);
  });

  // Phụ huynh và khách giữ nguyên danh sách phẳng cũ (không tiêu đề nhóm, cùng thứ tự).
  it.each([
    ["PARENT", true, ["/home", "/courses", "/contests", "/messages", "/settings/family"]],
    [null, false, ["/", "/courses", "/contests"]],
  ] as const)("%s: danh sách phẳng không đổi", (role, authed, expected) => {
    setRole(role, authed);
    render(<Sidebar />);
    expect(screen.queryAllByRole("group")).toHaveLength(0);
    const nav = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(within(nav).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(expected);
  });
});

describe("Sidebar — nhóm menu học viên thu/mở được", () => {
  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: true, activeRole: "STUDENT" });
    useSidebarStore.setState({ isCollapsed: false, closedGroups: DEFAULT_CLOSED_GROUPS });
    summary.incoming = 0;
    vi.mocked(usePathname).mockReturnValue("/home");
  });
  afterEach(() => {
    useAuthStore.setState({ isAuthenticated: false, activeRole: null });
    vi.mocked(usePathname).mockReturnValue("/");
  });

  const heading = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

  it("mặc định chỉ mở 'Học tập' (vừa màn hình đầu 1440x900); 'Giao lưu', 'Khác' thu lại", () => {
    render(<Sidebar />);
    expect(heading("Học tập").getAttribute("aria-expanded")).toBe("true");
    expect(heading("Giao lưu").getAttribute("aria-expanded")).toBe("false");
    expect(heading("Khác").getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("link", { name: /Bài tập/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Tin nhắn/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Xu/ })).toBeNull();
  });

  it("bấm tiêu đề mở nhóm và lưu lại trong store (nhớ qua lần tải sau)", () => {
    // Trang không thuộc menu: không nhóm nào bị khoá mở.
    vi.mocked(usePathname).mockReturnValue("/notifications");
    render(<Sidebar />);
    fireEvent.click(heading("Giao lưu"));
    expect(heading("Giao lưu").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: /Tin nhắn/ }).getAttribute("href")).toBe("/messages");
    expect(useSidebarStore.getState().closedGroups).toEqual(["more"]);
    fireEvent.click(heading("Học tập"));
    expect(screen.queryByRole("link", { name: /Bài tập/ })).toBeNull();
    expect(useSidebarStore.getState().closedGroups).toEqual(["more", "learn"]);
  });

  it("đang ở trang thuộc nhóm thu lại: nhóm đó mở và không thu được", () => {
    vi.mocked(usePathname).mockReturnValue("/coins/history");
    render(<Sidebar />);
    expect(heading("Khác").getAttribute("aria-expanded")).toBe("true");
    expect((heading("Khác") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("link", { name: /Xu/ }).getAttribute("aria-current")).toBe("page");
  });

  it("nhóm thu lại vẫn hiện badge của mục bị ẩn (lời mời kết bạn) ở tiêu đề", () => {
    summary.incoming = 2;
    render(<Sidebar />);
    expect(within(heading("Giao lưu")).getByRole("status", { name: "2 lời mời kết bạn mới" })).toBeTruthy();
  });

  it("sidebar dạng icon (thu gọn 60px): hiện đủ mục mọi nhóm, không có nút thu/mở nhóm", () => {
    useSidebarStore.setState({ isCollapsed: true });
    render(<Sidebar />);
    expect(screen.queryByRole("button", { name: /^Giao lưu/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Tin nhắn" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xu" })).toBeTruthy();
  });

  it("phụ huynh và khách: danh sách phẳng, không có nút nhóm", () => {
    useAuthStore.setState({ isAuthenticated: true, activeRole: "PARENT" });
    render(<Sidebar />);
    expect(screen.queryByRole("button", { name: /^(Học tập|Giao lưu|Khác)/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Tin nhắn/ })).toBeTruthy();
  });
});
