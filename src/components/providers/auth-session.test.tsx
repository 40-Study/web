import { render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthError } from "@/lib/errors";
import { PERMISSIONS } from "@/lib/permissions";
import { authService, type UnifiedRole, type UserResponseDto } from "@/services/auth.service";
import { ROLE_SELECTION_TOKEN_KEY, useAuthStore, type AuthUser } from "@/stores/auth.store";
import { Can } from "@/components/guards/can";
import { RoleGuard } from "@/components/guards/role-guard";
import { bootstrapAuthSession } from "./auth-session";

vi.mock("@/services/auth.service", () => ({
  authService: {
    getMe: vi.fn(),
    getMyRoles: vi.fn(),
    getMyPermissions: vi.fn(),
  },
}));

const user: UserResponseDto = {
  id: "user-1",
  username: "an",
  email: "an@example.com",
  full_name: "An",
  is_active: true,
  created_at: "2026-08-09T00:00:00Z",
};

// bootstrapAuthSession() giờ chỉ gọi GET /auth/me khi store đã có `user`
// cache (persist từ lần đăng nhập trước) — khách chưa từng đăng nhập không
// còn tự bắn 401 rồi refresh-token vô ích (QA khách P2, 260927; lý do và
// bucket rate-limit hiện tại: xem auth-session.ts). Mọi test dưới đây mô phỏng
// "phiên đã xác thực trước đó, cookie có thể còn hợp lệ" nên phải seed
// `user` giống với dữ liệu thật sự được persist cùng activeRole.
const authUser: AuthUser = { id: user.id, email: user.email, name: user.full_name ?? user.email };

const systemRole: UnifiedRole = {
  id: "system-role-1",
  type: "system",
  role_name: "SYSTEM_ADMIN",
  display_name: "Quản trị hệ thống",
};

const organizationRole: UnifiedRole = {
  id: "org-role-1",
  type: "organization",
  role_name: "TEACHER",
  display_name: "Giáo viên - ForteX",
  organization_id: "org-1",
  organization_name: "ForteX",
};

describe("cookie-backed auth bootstrap", () => {
  beforeEach(() => {
    vi.mocked(authService.getMe).mockReset();
    vi.mocked(authService.getMyRoles).mockReset();
    vi.mocked(authService.getMyPermissions).mockReset();
    window.localStorage.clear();
    window.sessionStorage.clear();
    useAuthStore.getState().clearServerSession();
    useAuthStore.setState({ hasHydrated: true });
  });

  it("restores a valid system role and hydrates known permission names", async () => {
    useAuthStore.setState({
      user: authUser,
      activeRole: "SYSTEM_ADMIN",
      activeUnifiedRole: systemRole,
    });
    vi.mocked(authService.getMe).mockResolvedValue(user);
    vi.mocked(authService.getMyRoles).mockResolvedValue({ roles: [systemRole] });
    vi.mocked(authService.getMyPermissions).mockResolvedValue([
      PERMISSIONS.MANAGE_USERS,
      "future_backend_permission",
    ]);

    await expect(bootstrapAuthSession()).resolves.toBe("authenticated");

    expect(authService.getMyPermissions).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "authenticated",
      isAuthenticated: true,
      activeUnifiedRole: systemRole,
      activeRole: "SYSTEM_ADMIN",
      permissions: [PERMISSIONS.MANAGE_USERS],
    });
  });

  it("loads permissions for an organization role from the caller-scoped endpoint", async () => {
    useAuthStore.setState({
      user: authUser,
      activeRole: "TEACHER",
      activeUnifiedRole: organizationRole,
    });
    vi.mocked(authService.getMe).mockResolvedValue(user);
    vi.mocked(authService.getMyRoles).mockResolvedValue({ roles: [organizationRole] });
    vi.mocked(authService.getMyPermissions).mockResolvedValue([PERMISSIONS.MANAGE_OWN_CLASSES]);

    await bootstrapAuthSession();

    expect(authService.getMyPermissions).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().permissions).toEqual([PERMISSIONS.MANAGE_OWN_CLASSES]);
  });

  it("clears a stale active role while keeping the verified session authenticated", async () => {
    useAuthStore.setState({
      user: authUser,
      activeRole: "SYSTEM_ADMIN",
      activeUnifiedRole: systemRole,
      permissions: [PERMISSIONS.MANAGE_USERS],
    });
    vi.mocked(authService.getMe).mockResolvedValue(user);
    vi.mocked(authService.getMyRoles).mockResolvedValue({ roles: [organizationRole] });

    await bootstrapAuthSession();

    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "authenticated",
      activeRole: null,
      activeUnifiedRole: null,
      permissions: [],
    });
  });

  // Lỗi 2 (fullstack-verify-260922): học viên/giảng viên nhận 403 khi nạp quyền; bootstrap từng
  // xoá cả phiên đã xác thực, đẩy người dùng về trang chọn vai trò ngay sau khi đăng nhập.
  it("keeps the verified session and role when loading permissions fails", async () => {
    const studentRole: UnifiedRole = { id: "system-role-student", type: "system", role_name: "STUDENT", display_name: "Học viên" };
    useAuthStore.setState({ user: authUser, activeRole: "STUDENT", activeUnifiedRole: studentRole });
    vi.mocked(authService.getMe).mockResolvedValue(user);
    vi.mocked(authService.getMyRoles).mockResolvedValue({ roles: [studentRole] });
    vi.mocked(authService.getMyPermissions).mockRejectedValue(new Error("Request failed with status code 403"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(bootstrapAuthSession()).resolves.toBe("authenticated");

    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "authenticated",
      isAuthenticated: true,
      activeRole: "STUDENT",
      activeUnifiedRole: studentRole,
      permissions: [],
    });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("becomes anonymous and clears stale authority when server validation fails", async () => {
    useAuthStore.setState({
      user: authUser,
      activeRole: "SYSTEM_ADMIN",
      activeUnifiedRole: systemRole,
      permissions: [PERMISSIONS.MANAGE_USERS],
    });
    vi.mocked(authService.getMe).mockRejectedValue(new Error("unauthorized"));

    await expect(bootstrapAuthSession()).resolves.toBe("anonymous");

    // getMe và getMyRoles chạy song song (bớt một vòng mạng); getMe lỗi thì không nạp quyền.
    expect(authService.getMyPermissions).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "anonymous",
      isAuthenticated: false,
      user: null,
      activeRole: null,
      permissions: [],
    });
  });

  // Review đối kháng (plans/reports/review-260928-users-pr72-pr28.md, finding #5 MAJOR): phải
  // phân biệt "bị khoá" bằng error.code === "ACCOUNT_LOCKED", KHÔNG so nguyên văn message tiếng
  // Việt — test này dùng error.code thật (không phải error.message) để xác nhận toast đúng.
  it("shows the ACCOUNT_LOCKED toast and clears session when getMe fails with that code", async () => {
    // Phải có `user` cache: từ QA khách P2 (main), bootstrap bỏ qua getMe() khi chưa từng đăng
    // nhập — thiếu dòng này thì nhánh ACCOUNT_LOCKED không bao giờ được chạy tới.
    useAuthStore.setState({
      user: authUser,
      activeRole: "STUDENT",
      activeUnifiedRole: { id: "system-role-student", type: "system", role_name: "STUDENT", display_name: "Học viên" },
    });
    vi.mocked(authService.getMe).mockRejectedValue(new AuthError("Tài khoản đã bị khoá", "ACCOUNT_LOCKED"));
    const toastError = vi.spyOn(toast, "error").mockImplementation(() => "" as never);

    await expect(bootstrapAuthSession()).resolves.toBe("anonymous");

    expect(authService.getMe).toHaveBeenCalled();
    expect(toastError).toHaveBeenCalledWith(
      "Tài khoản đã bị khoá",
      expect.objectContaining({ description: expect.any(String) })
    );
    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "anonymous",
      isAuthenticated: false,
      activeRole: null,
    });
    toastError.mockRestore();
  });

  it("does NOT show the ACCOUNT_LOCKED toast for a generic 401 (different code)", async () => {
    // Có `user` cache để getMe() thật sự chạy — nếu không, test này xanh rỗng (không gọi gì cả).
    useAuthStore.setState({ user: authUser });
    vi.mocked(authService.getMe).mockRejectedValue(new AuthError("Invalid or expired token", "AUTH_ERROR"));
    const toastError = vi.spyOn(toast, "error").mockImplementation(() => "" as never);

    await expect(bootstrapAuthSession()).resolves.toBe("anonymous");

    expect(authService.getMe).toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
    toastError.mockRestore();
  });

  // C3 / N-08 (QA vòng 2): phiên đang có bị mất (401 cả sau refresh) → layout đưa về /login; phải
  // có thông báo tiếng Việt cho biết lý do thay vì bị đá đi âm thầm.
  it("phiên đang có bị 401 (không phải khoá) -> toast 'Phiên đăng nhập đã hết hạn' tiếng Việt", async () => {
    useAuthStore.setState({ user: authUser });
    vi.mocked(authService.getMe).mockRejectedValue(new AuthError("Invalid or expired token", "AUTH_ERROR"));
    const toastInfo = vi.spyOn(toast, "info").mockImplementation(() => "" as never);

    await expect(bootstrapAuthSession()).resolves.toBe("anonymous");

    expect(toastInfo).toHaveBeenCalledWith("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
    toastInfo.mockRestore();
  });

  it("lỗi không phải 401 (vd. mất mạng) -> KHÔNG báo hết phiên", async () => {
    useAuthStore.setState({ user: authUser });
    vi.mocked(authService.getMe).mockRejectedValue(new Error("network down"));
    const toastInfo = vi.spyOn(toast, "info").mockImplementation(() => "" as never);

    await bootstrapAuthSession();

    expect(toastInfo).not.toHaveBeenCalled();
    toastInfo.mockRestore();
  });

  // QA khách P2 (260927): trước đây MỌI lần tải trang (kể cả khách chưa từng
  // đăng nhập, không có `user` cache) đều gọi GET /auth/me -> 401 -> tự động
  // POST /auth/refresh-token. Hồi đó refresh còn dùng chung bucket với
  // /auth/login nên người dùng login ngay sau đó bị 429; từ backend #69
  // refresh-token có bucket riêng, test này giữ để khách không bắn request thừa.
  it("khách chưa từng đăng nhập (không có user cache) không gọi getMe/refresh-token", async () => {
    // beforeEach đã clearServerSession() -> user: null, không set thêm gì.
    await expect(bootstrapAuthSession()).resolves.toBe("anonymous");

    expect(authService.getMe).not.toHaveBeenCalled();
    expect(authService.getMyRoles).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "anonymous",
      isAuthenticated: false,
      user: null,
    });
  });

  // Tài khoản nhiều vai trò (vd teacher1): /auth/login không trả `user`, nên sau select-role
  // store vẫn chưa có `user` cache. Bootstrap ép (forceFresh) ngay sau select-role / OAuth
  // success PHẢI gọi getMe và lưu `user` vào "auth-storage" — nếu không, mọi lần tải lại trang
  // rơi vào guard khách ở trên và bị đá về /login dù cookie phiên hợp lệ.
  it("bootstrap ngay sau khi hoàn tất đăng nhập gọi getMe dù chưa có user cache và lưu user", async () => {
    const teacherRole: UnifiedRole = { id: "system-role-teacher", type: "system", role_name: "TEACHER", display_name: "Giáo viên" };
    useAuthStore.setState({ activeRole: "TEACHER", activeUnifiedRole: teacherRole });
    vi.mocked(authService.getMe).mockResolvedValue(user);
    vi.mocked(authService.getMyRoles).mockResolvedValue({ roles: [teacherRole, systemRole] });
    vi.mocked(authService.getMyPermissions).mockResolvedValue([]);

    await expect(bootstrapAuthSession(true)).resolves.toBe("authenticated");

    expect(authService.getMe).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState()).toMatchObject({
      sessionStatus: "authenticated",
      user: authUser,
      activeRole: "TEACHER",
    });
    const persisted = JSON.parse(window.localStorage.getItem("auth-storage") ?? "{}");
    expect(persisted.state.user).toEqual(authUser);
  });

  it("keeps the multi-role selection token in sessionStorage only", async () => {
    useAuthStore.getState().setSessionToken("tab-scoped-token");
    useAuthStore.getState().setAuthenticated(true);
    useAuthStore.getState().setPermissions([PERMISSIONS.MANAGE_USERS]);
    await Promise.resolve();

    const persisted = JSON.parse(window.localStorage.getItem("auth-storage") ?? "{}");
    expect(persisted.state).not.toHaveProperty("sessionToken");
    expect(persisted.state).not.toHaveProperty("isAuthenticated");
    expect(persisted.state).not.toHaveProperty("permissions");
    expect(window.sessionStorage.getItem(ROLE_SELECTION_TOKEN_KEY)).toBe("tab-scoped-token");
  });

  it("does not render guarded content while checking and Can uses hydrated permissions", () => {
    useAuthStore.setState({
      sessionStatus: "checking",
      isAuthenticated: false,
      activeRole: "SYSTEM_ADMIN",
      permissions: [PERMISSIONS.MANAGE_USERS],
    });
    const { rerender } = render(
      <>
        <RoleGuard roles={["SYSTEM_ADMIN"]}>
          <span>Nội dung bảo vệ</span>
        </RoleGuard>
        <Can permission={PERMISSIONS.MANAGE_USERS} fallback={<span>Ẩn</span>}>
          <span>Quản lý người dùng</span>
        </Can>
      </>
    );

    expect(screen.queryByText("Nội dung bảo vệ")).toBeNull();
    expect(screen.queryByText("Ẩn")).not.toBeNull();

    useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true });
    rerender(
      <Can permission={PERMISSIONS.MANAGE_USERS}>
        <span>Quản lý người dùng</span>
      </Can>
    );
    expect(screen.queryByText("Quản lý người dùng")).not.toBeNull();
  });
});
