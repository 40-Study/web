/**
 * QA 260927 guest P1 — bottom-tab nav mobile cho khách chưa đăng nhập.
 *
 * Proves: bộ tab "guest" KHÔNG còn dẫn thẳng vào tường đăng nhập
 * (/home, /schedule, /leaderboard) — chỉ còn Trang chủ (/), Khoá học
 * (/courses), Đăng nhập (/login).
 *
 * Dự án chưa cài `@testing-library/jest-dom` (không có trong `vitest.setup.ts`),
 * nên đọc thẳng `.getAttribute("href")` thay vì matcher `toHaveAttribute()`.
 */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePathname } from "next/navigation";
import { BottomNav } from "./bottom-nav";
import { useAuthStore } from "@/stores/auth.store";
import { isRouteAllowedForRole, type NavRole } from "@/lib/routes";
import { TEACHER_MENU_ITEMS } from "./teacher-menu";
import { buildStudentMenuItems } from "./student-menu";

// Hộp "Khác" của giảng viên dựng RoleSwitchList (đọc vai trò + đổi vai) — test này không dựng QueryClientProvider.
// Badge "Quản lý bài tập" (backend #251) gọi react-query; test menu không dựng QueryClient.
vi.mock("@/hooks/queries/use-assignment-manage", () => ({
  useIsTeacherRole: () => false,
  useTeacherTodoCount: () => ({ data: undefined }),
}));
vi.mock("@/hooks/queries/use-auth", () => ({
  useMyRoles: () => ({ data: undefined }),
  useSwitchRole: () => ({ mutate: vi.fn(), isPending: false }),
}));

// Badge lời mời đọc /friends/summary qua React Query; test này không dựng QueryClientProvider.
// Badge "Bài tập" và chấm live đọc API qua React Query; test này không dựng QueryClientProvider.
const navBadges = vi.hoisted(() => ({ due: 0, live: false, enabledCalls: [] as boolean[], liveEnabledCalls: [] as boolean[] }));
vi.mock("@/hooks/queries/use-student-nav-badges", () => ({
  useDueAssignmentCount: (enabled: boolean) => (navBadges.enabledCalls.push(enabled), enabled ? navBadges.due : 0),
  useHasLiveSessionNow: (enabled: boolean) => (navBadges.liveEnabledCalls.push(enabled), enabled && navBadges.live),
}));

// Mục "Tin nhắn" trong hộp Khác mang badge tin chưa đọc (React Query).
vi.mock("@/hooks/queries/use-conversations", () => ({
  useUnreadCount: () => ({ data: { total_unread: 0, conversations: [] } }),
}));

vi.mock("@/hooks/queries/use-friends", () => ({
  useFriendSummary: () => ({ data: { friends_count: 0, incoming_requests: 2, outgoing_requests: 0 } }),
}));

describe("BottomNav — bộ tab guest", () => {
  it("guest: chỉ Trang chủ(/), Khoá học(/courses), Cuộc thi(/contests), Đăng nhập(/login)", () => {
    render(<BottomNav role="guest" />);

    const home = screen.getByRole("link", { name: /Trang chủ/i });
    expect(home.getAttribute("href")).toBe("/");

    const courses = screen.getByRole("link", { name: /Khoá học/i });
    expect(courses.getAttribute("href")).toBe("/courses");

    // Q5-PG-09: /contests là trang công khai.
    const contests = screen.getByRole("link", { name: /Cuộc thi/i });
    expect(contests.getAttribute("href")).toBe("/contests");

    const login = screen.getByRole("link", { name: /Đăng nhập/i });
    expect(login.getAttribute("href")).toBe("/login");

    // Không còn mục nào dẫn tới route yêu cầu đăng nhập
    expect(screen.queryByText("Lịch học")).toBeNull();
    expect(screen.queryByText("Xếp hạng")).toBeNull();
  });

  // Bạn bè và Xếp hạng chuyển vào hộp "Khác" (bottom-nav học viên 5 tab); badge lời mời đi theo mục.
  it("student: Trang chủ trỏ /home (không phải /), có Bạn bè -> /friends kèm badge lời mời", () => {
    useAuthStore.setState({ activeRole: "STUDENT" });
    render(<BottomNav role="student" />);

    const home = screen.getByRole("link", { name: /Trang chủ/i });
    expect(home.getAttribute("href")).toBe("/home");
    fireEvent.click(screen.getByRole("button", { name: /Khác/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Xếp hạng")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: /Bạn bè/ }).getAttribute("href")).toBe("/friends");
    expect(within(dialog).getByRole("status", { name: "2 lời mời kết bạn mới" })).toBeTruthy();
    useAuthStore.setState({ activeRole: null });
  });

  // A-08: đường vào danh sách buổi livestream (nay trong hộp "Khác"); chỉ có ở bộ tab học viên.
  it("student: có Livestream -> /livestream; các vai khác không có", () => {
    useAuthStore.setState({ activeRole: "STUDENT" });
    const { unmount } = render(<BottomNav role="student" />);
    fireEvent.click(screen.getByRole("button", { name: /Khác/ }));
    expect(within(screen.getByRole("dialog")).getByRole("link", { name: /Livestream/ }).getAttribute("href")).toBe("/livestream");
    unmount();

    for (const role of ["parent", "teacher", "guest", "admin"] as const) {
      const r = render(<BottomNav role={role} />);
      expect(screen.queryByText("Live")).toBeNull();
      expect(screen.queryByText("Livestream")).toBeNull();
      r.unmount();
    }
    useAuthStore.setState({ activeRole: null });
  });

  it("chỉ student có Bạn bè: parent, teacher, guest, admin không có", () => {
    for (const role of ["parent", "teacher", "guest", "admin"] as const) {
      const { unmount } = render(<BottomNav role={role} />);
      expect(screen.queryByText("Bạn bè")).toBeNull();
      unmount();
    }
  });

  it("tab student nhưng vai thật là TEACHER: ẩn Bạn bè (không phụ thuộc prop role)", () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    render(<BottomNav role="student" />);
    expect(screen.getByText("Trang chủ")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Khác/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByText("Bạn bè")).toBeNull();
    expect(within(dialog).getByText("Khám phá")).toBeTruthy();
    useAuthStore.setState({ activeRole: null });
  });

  it("parent: nhãn Con của tôi trỏ /settings/family", () => {
    render(<BottomNav role="parent" />);

    const family = screen.getByRole("link", { name: /Con của tôi/i });
    expect(family.getAttribute("href")).toBe("/settings/family");
  });

  // Q5-PG-09: phụ huynh phải vào được Tin nhắn từ bottom-nav ở 390px.
  it("parent: có Tin nhắn trỏ /messages", () => {
    render(<BottomNav role="parent" />);
    expect(screen.getByRole("link", { name: /Tin nhắn/i }).getAttribute("href")).toBe("/messages");
  });

  // Q5-T12: phần còn lại của app gọi vai này là "Học viên".
  it("teacher: tab danh sách người học ghi 'Học viên', không còn 'Học sinh'", () => {
    render(<BottomNav role="teacher" />);
    expect(screen.getByRole("link", { name: /Học viên/ }).getAttribute("href")).toBe("/teacher/students");
    expect(screen.queryByText("Học sinh")).toBeNull();
  });
});

/**
 * Review PR #26 MAJOR #1: menu ẩn nhưng route vẫn mở là lỗi CHÍNH. Test này
 * duyệt từng tab thật sự render cho từng role và khẳng định
 * `isRouteAllowedForRole` (cùng bảng `ROLE_SCOPED_ROUTES` route guard ở
 * `(app)/layout.tsx` đọc) không bao giờ từ chối một route mà menu đang hiển
 * thị — nếu ai thêm tab mới vào `navConfigs` mà quên thêm entry tương ứng vào
 * `ROLE_SCOPED_ROUTES`, test này đỏ ngay (route sẽ bị "không nằm trong bảng"
 * -> mặc định cho qua -> không phát hiện được lệch NGƯỢC hướng, nhưng lệch
 * đúng hướng nguy hiểm — menu hiện mà route chặn — luôn bị bắt).
 */
describe("BottomNav x isRouteAllowedForRole — menu hiển thị route nào thì route đó phải cho vai trò này vào", () => {
  const ROLE_TO_NAV_ROLE: Record<"student" | "parent" | "guest" | "admin", NavRole> = {
    student: "STUDENT",
    parent: "PARENT",
    guest: "GUEST",
    admin: "ADMIN",
  };

  for (const [bottomNavRole, navRole] of Object.entries(ROLE_TO_NAV_ROLE) as [
    keyof typeof ROLE_TO_NAV_ROLE,
    NavRole,
  ][]) {
    it(`role="${bottomNavRole}" — mọi tab hiển thị đều isRouteAllowedForRole(_, "${navRole}") === true`, () => {
      render(<BottomNav role={bottomNavRole} />);
      const links = screen.getAllByRole("link");
      expect(links.length).toBeGreaterThan(0);

      for (const link of links) {
        const href = link.getAttribute("href");
        expect(href).toBeTruthy();
        expect(isRouteAllowedForRole(href!, navRole)).toBe(true);
      }
    });
  }
});

// B-11: giảng viên thêm tab Tin nhắn. 390px chia đều cho N tab: quá 6 tab thì nhãn 11px của tab sát nhau bị cắt/chồng,
// và min-w-[56px] x 7 = 392px tràn khung. Ảnh teacher-messages-390 (plans/reports/fix-w2c-261004) cho thấy 6 tab vừa.
describe("BottomNav — bộ tab teacher ở khung hẹp", () => {
  it("teacher: đủ 6 tab gồm Tin nhắn, mỗi tab co giãn đều (flex-1 min-w-0) thay vì bề rộng cố định", () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    render(<BottomNav role="teacher" />);

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(6);
    expect(screen.getByRole("link", { name: /Tin nhắn/ }).getAttribute("href")).toBe("/messages");
    for (const link of links) {
      expect(link.className).toContain("flex-1");
      expect(link.className).toContain("min-w-0");
      expect(link.className).not.toMatch(/min-w-\[\d+px\]/);
    }
  });
});

// QA vòng 2 (F-15): bộ tab học viên có 7 tab. Đo thật ở 390px: nav inset 16px mỗi bên -> mỗi tab 51px, nhãn
// "Trang chủ" 11px rộng 53px (tràn tab), "Khoá học"/"Xếp hạng" cách nhau 0.9px nên chữ dính nhau. Inset hẹp hơn
// ở màn hình nhỏ + nhãn 10px để có khoảng thở; từ `sm` trở lên trả về kích thước cũ.
describe("BottomNav — nhãn không dính nhau ở 390px", () => {
  it("student: nav dùng inset hẹp ở mobile và nhãn 10px (11px từ sm)", () => {
    useAuthStore.setState({ activeRole: "STUDENT" });
    const { container } = render(<BottomNav role="student" />);

    const navClasses = container.querySelector("nav")!.className.split(/\s+/);
    expect(navClasses).toContain("left-2");
    expect(navClasses).toContain("right-2");
    expect(navClasses).toContain("sm:left-4");
    expect(navClasses).toContain("sm:right-4");

    const label = screen.getByText("Trang chủ");
    expect(label.className).toContain("text-[10px]");
    expect(label.className).toContain("sm:text-[11px]");
    useAuthStore.setState({ activeRole: null });
  });
});

// Q3-11: ở 390px bottom-nav chỉ có 6 tab nên Lớp học / Bài tập / Cuộc thi không với tới được bằng chạm.
describe("BottomNav — giảng viên với tới MỌI trang của sidebar (Q3-11)", () => {
  const openMore = () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    render(<BottomNav role="teacher" />);
    fireEvent.click(screen.getByRole("button", { name: /Khác/ }));
    return screen.getByRole("dialog");
  };

  it("mọi href trong TEACHER_MENU_ITEMS xuất hiện ở tab hoặc trong hộp 'Khác'", () => {
    const dialog = openMore();
    const reachable = new Set([
      // hidden: true vì hộp thoại modal đặt aria-hidden lên các tab phía sau nó (đúng hành vi mong muốn).
      ...screen.getAllByRole("link", { hidden: true }).map((l) => l.getAttribute("href")),
      ...within(dialog).getAllByRole("link").map((l) => l.getAttribute("href")),
    ]);
    for (const item of TEACHER_MENU_ITEMS) {
      expect(reachable.has(item.href), `thiếu ${item.href}`).toBe(true);
    }
    // Thống kê (rời tab dưới), Bài tập, Cuộc thi nằm trong hộp Khác; Lớp học là tab nên không lặp lại trong hộp.
    for (const name of ["Thống kê", "Quản lý bài tập", "Cuộc thi"]) {
      expect(within(dialog).getByRole("link", { name })).toBeTruthy();
    }
    expect(within(dialog).queryByRole("link", { name: "Lớp học" })).toBeNull();
    useAuthStore.setState({ activeRole: null });
  });

  it("hộp 'Khác' không lặp lại mục đã có tab và đóng lại khi chọn một trang", () => {
    const dialog = openMore();
    expect(within(dialog).queryByRole("link", { name: "Tin nhắn" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("link", { name: "Thống kê" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    useAuthStore.setState({ activeRole: null });
  });

  it("chỉ giảng viên và học viên có tab 'Khác'", () => {
    for (const role of ["parent", "guest", "admin"] as const) {
      const { unmount } = render(<BottomNav role={role} />);
      expect(screen.queryByRole("button", { name: /Khác/ })).toBeNull();
      unmount();
    }
  });
});

describe("BottomNav — tab Lớp học của giảng viên", () => {
  it("có tab 'Lớp học' (/teacher/classes) thay cho 'Thống kê', sáng khi ở mọi trang con của lớp", () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    vi.mocked(usePathname).mockReturnValue("/teacher/classes/abc/attendance");
    render(<BottomNav role="teacher" />);
    const classes = screen.getByRole("link", { name: /Lớp học/ });
    expect(classes.getAttribute("href")).toBe("/teacher/classes");
    expect(classes.className).toContain("text-primary-600");
    expect(screen.queryByRole("link", { name: /Thống kê/ })).toBeNull();
    // Đang ở trang lớp thì "Khác" không sáng.
    expect(screen.getByRole("button", { name: /Khác/ }).className).not.toContain("text-primary-600");
    vi.mocked(usePathname).mockReturnValue("/");
    useAuthStore.setState({ activeRole: null });
  });

  it("đang ở Thống kê (giờ nằm trong 'Khác'): tab 'Khác' sáng", () => {
    useAuthStore.setState({ activeRole: "TEACHER" });
    vi.mocked(usePathname).mockReturnValue("/teacher/analytics");
    render(<BottomNav role="teacher" />);
    expect(screen.getByRole("button", { name: /Khác/ }).className).toContain("text-primary-600");
    vi.mocked(usePathname).mockReturnValue("/");
    useAuthStore.setState({ activeRole: null });
  });
});

describe("BottomNav — landmark có tên (Q8-PG-10)", () => {
  it("nav có aria-label để không trùng landmark không tên với nav khác của trang (axe landmark-unique)", () => {
    useAuthStore.setState({ isAuthenticated: false, activeRole: null });
    render(<BottomNav />);
    expect(screen.getByRole("navigation", { name: "Điều hướng nhanh" })).toBeTruthy();
  });
});

describe("BottomNav — học viên 5 tab + 'Khác'", () => {
  const STUDENT = () => useAuthStore.setState({ isAuthenticated: true, activeRole: "STUDENT", user: { id: "u1" } as never });
  const reset = () => {
    useAuthStore.setState({ isAuthenticated: false, activeRole: null, user: null });
    vi.mocked(usePathname).mockReturnValue("/");
    navBadges.due = 0;
    navBadges.live = false;
  };

  it("đúng 4 tab Trang chủ, Học tập, Bài tập, Lịch theo thứ tự, rồi nút Khác", () => {
    STUDENT();
    render(<BottomNav role="student" />);
    const nav = screen.getByRole("navigation", { name: "Điều hướng nhanh" });
    expect(within(nav).getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["Trang chủ", "/home"],
      ["Học tập", "/my-courses"],
      ["Bài tập", "/my-assignments"],
      ["Lịch", "/schedule"],
    ]);
    expect(within(nav).getByRole("button", { name: /Khác/ })).toBeTruthy();
    reset();
  });

  it("hộp Khác có Live, Điểm, Chuyên cần, Chứng chỉ, Khám phá, Xếp hạng, Bạn bè, Cá nhân; không lặp tab", () => {
    STUDENT();
    render(<BottomNav role="student" />);
    fireEvent.click(screen.getByRole("button", { name: /Khác/ }));
    const sheet = screen.getByRole("navigation", { name: "Trang học tập khác" });
    const hrefs = within(sheet).getAllByRole("link").map((l) => l.getAttribute("href"));
    for (const href of ["/livestream", "/my-grades", "/my-attendance", "/certificates", "/courses", "/leaderboard", "/friends", "/profile/u1"]) {
      expect(hrefs, href).toContain(href);
    }
    for (const tab of ["/home", "/my-courses", "/my-assignments", "/schedule"]) expect(hrefs).not.toContain(tab);
    reset();
  });

  // Từ 390 vào được mọi trang học tập trong <= 2 chạm: mọi mục sidebar học viên nằm ở tab hoặc trong hộp Khác.
  it("mọi mục sidebar học viên với tới được từ tab hoặc hộp Khác", () => {
    STUDENT();
    render(<BottomNav role="student" />);
    const tabs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    fireEvent.click(screen.getByRole("button", { name: /Khác/ }));
    const sheet = within(screen.getByRole("dialog")).getAllByRole("link").map((l) => l.getAttribute("href"));
    const reachable = new Set([...tabs, ...sheet]);
    for (const item of buildStudentMenuItems("/home", "Gia đình")) {
      if (!item.roles.includes("STUDENT")) continue;
      expect(reachable.has(item.href), `thiếu ${item.href}`).toBe(true);
    }
    reset();
  });

  it("tab Bài tập có số bài cần làm; tab Lịch có chấm khi đang có buổi live", () => {
    STUDENT();
    // Chấm live chỉ hỏi API khi thanh tab dưới hiện (dưới lg).
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }));
    navBadges.due = 3;
    navBadges.live = true;
    render(<BottomNav role="student" />);
    const assignments = screen.getByRole("link", { name: /Bài tập/ });
    expect(within(assignments).getByRole("status", { name: "3 bài tập cần làm" }).textContent).toBe("3");
    expect(within(screen.getByRole("link", { name: /Lịch/ })).getByRole("status", { name: "Có buổi học đang live" })).toBeTruthy();
    vi.unstubAllGlobals();
    reset();
  });

  it("màn rộng (thanh tab dưới ẩn): chấm live không hỏi API", () => {
    STUDENT();
    navBadges.liveEnabledCalls.length = 0;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    render(<BottomNav role="student" />);
    expect(navBadges.liveEnabledCalls.length).toBeGreaterThan(0);
    expect(navBadges.liveEnabledCalls.every((enabled) => !enabled)).toBe(true);
    vi.unstubAllGlobals();
    reset();
  });

  it.each(["TEACHER", "PARENT"])("bộ tab học viên nhưng vai thật %s: badge và chấm live không hỏi API", (role) => {
    useAuthStore.setState({ isAuthenticated: true, activeRole: role, roles: [] });
    navBadges.enabledCalls.length = 0;
    navBadges.liveEnabledCalls.length = 0;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }));
    render(<BottomNav role="student" />);
    expect(navBadges.enabledCalls.every((enabled) => !enabled)).toBe(true);
    expect(navBadges.liveEnabledCalls.every((enabled) => !enabled)).toBe(true);
    vi.unstubAllGlobals();
    reset();
  });

  it("vai tổ chức có vai STUDENT hệ thống (QA3_STUDENT): có badge và chấm live như học viên", () => {
    useAuthStore.setState({
      isAuthenticated: true,
      activeRole: "QA3_STUDENT",
      roles: [{ role_name: "STUDENT", type: "system" }, { role_name: "QA3_STUDENT", type: "organization" }] as never,
    });
    navBadges.due = 2;
    navBadges.live = true;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }));
    render(<BottomNav role="student" />);
    expect(screen.getByRole("status", { name: "2 bài tập cần làm" })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Có buổi học đang live" })).toBeTruthy();
    vi.unstubAllGlobals();
    useAuthStore.setState({ roles: [] });
    reset();
  });

  it("không có bài cần làm, không có live: không badge", () => {
    STUDENT();
    render(<BottomNav role="student" />);
    expect(screen.queryByRole("status", { name: /bài tập cần làm/ })).toBeNull();
    expect(screen.queryByRole("status", { name: /đang live/ })).toBeNull();
    reset();
  });

  it("Học tập sáng ở trang con của khoá; Khác sáng khi đang ở trang nằm trong hộp", () => {
    STUDENT();
    vi.mocked(usePathname).mockReturnValue("/my-courses/abc");
    const { unmount } = render(<BottomNav role="student" />);
    expect(screen.getByRole("link", { name: /Học tập/ }).className).toContain("text-primary-600");
    expect(screen.getByRole("button", { name: /Khác/ }).className).not.toContain("text-primary-600");
    unmount();
    vi.mocked(usePathname).mockReturnValue("/my-grades");
    render(<BottomNav role="student" />);
    expect(screen.getByRole("button", { name: /Khác/ }).className).toContain("text-primary-600");
    reset();
  });
});
