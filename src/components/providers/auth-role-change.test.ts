/**
 * GD0 B0d/W0d: sau khi người nhận xác nhận chuyển quyền sở hữu, refresh của CHỦ CŨ trả role_changed kèm vai mới:
 * keep_as = ORG_ADMIN -> Quản trị tổ chức cùng tổ chức (active_org giữ nguyên), keep_as = none -> vai vào cửa (bỏ
 * active_org). Không bắt đăng nhập lại: chọn đúng vai ở tổ chức cũ và về /org, hoặc về trang chủ của vai vào cửa.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  bootstrap: vi.fn(),
  toastInfo: vi.fn(),
  toastSuccess: vi.fn(),
}));
vi.mock("./auth-session", () => ({ bootstrapAuthSession: mocks.bootstrap }));
vi.mock("sonner", () => ({ toast: { info: mocks.toastInfo, success: mocks.toastSuccess } }));

import { applyServerRoleChange } from "./auth-role-change";
import type { UnifiedRole } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";

const orgRole = (id: string, name: string, orgId: string): UnifiedRole => ({
  id,
  type: "organization",
  role_name: name,
  organization_id: orgId,
  organization_name: orgId,
  display_name: name,
});
const OWNER_A = orgRole("r-owner-a", "ORG_OWNER", "org-a");
const ADMIN_A = orgRole("r-admin-a", "ORG_ADMIN", "org-a");
const ADMIN_B = orgRole("r-admin-b", "ORG_ADMIN", "org-b");
const STUDENT: UnifiedRole = {
  id: "s-student",
  type: "system",
  role_name: "STUDENT",
  display_name: "Học viên",
};

let hrefSetter: ReturnType<typeof vi.fn<(value: string) => void>>;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.bootstrap.mockReset();
  mocks.toastInfo.mockReset();
  mocks.toastSuccess.mockReset();
  hrefSetter = vi.fn<(value: string) => void>();
  vi.stubGlobal("location", {
    ...window.location,
    set href(value: string) {
      hrefSetter(value);
    },
  });
  useAuthStore.setState({
    activeRole: "ORG_OWNER",
    activeUnifiedRole: OWNER_A,
    roles: [OWNER_A, ADMIN_B, STUDENT],
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Bootstrap thật khớp vai theo tên; giữ ORG_ADMIN ở hai tổ chức thì không chọn được (activeUnifiedRole null). */
function bootstrapResolves(roles: UnifiedRole[], picked: UnifiedRole | null) {
  mocks.bootstrap.mockImplementation(async () => {
    useAuthStore.setState({
      roles,
      activeUnifiedRole: picked,
      activeRole: picked ? picked.role_name : null,
    });
    return "authenticated";
  });
}

describe("applyServerRoleChange — chủ cũ sau khi chuyển quyền sở hữu", () => {
  it("keep_as = ORG_ADMIN: chọn Quản trị tổ chức của ĐÚNG tổ chức cũ, báo đã chuyển quyền, về /org", async () => {
    bootstrapResolves([ADMIN_A, ADMIN_B, STUDENT], null);
    await applyServerRoleChange("ORG_ADMIN");
    const state = useAuthStore.getState();
    expect(state.activeRole).toBe("ORG_ADMIN");
    expect(state.activeUnifiedRole).toEqual(ADMIN_A);
    expect(mocks.toastInfo).toHaveBeenCalledWith(
      "Quyền sở hữu tổ chức đã được chuyển",
      expect.objectContaining({ description: expect.stringContaining("Quản trị tổ chức") })
    );
    vi.runAllTimers();
    expect(hrefSetter).toHaveBeenCalledWith("/org");
  });

  it("keep_as = none: về trang chủ của vai vào cửa, không bắt đăng nhập lại", async () => {
    bootstrapResolves([ADMIN_B, STUDENT], STUDENT);
    await applyServerRoleChange("STUDENT");
    expect(useAuthStore.getState().activeUnifiedRole).toEqual(STUDENT);
    expect(mocks.toastInfo).toHaveBeenCalledWith(
      "Quyền sở hữu tổ chức đã được chuyển",
      expect.objectContaining({ description: "Bạn không còn vai quản trị trong tổ chức này." })
    );
    vi.runAllTimers();
    expect(hrefSetter).toHaveBeenCalledWith("/home");
  });

  it("keep_as = none, vai vào cửa là Giảng viên: báo chuyển quyền sở hữu, KHÔNG báo 'hồ sơ giáo viên đã được duyệt'", async () => {
    const teacher: UnifiedRole = {
      id: "s-t",
      type: "system",
      role_name: "TEACHER",
      display_name: "GV",
    };
    bootstrapResolves([teacher, ADMIN_B], teacher);
    await applyServerRoleChange("TEACHER");
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastInfo).toHaveBeenCalledWith(
      "Quyền sở hữu tổ chức đã được chuyển",
      expect.objectContaining({ description: "Bạn không còn vai quản trị trong tổ chức này." })
    );
    vi.runAllTimers();
    expect(hrefSetter).toHaveBeenCalledWith("/teacher/schedule");
  });

  it("đổi vai khác (duyệt giáo viên) giữ hành vi cũ", async () => {
    useAuthStore.setState({ activeRole: "STUDENT", activeUnifiedRole: STUDENT });
    const teacher: UnifiedRole = {
      id: "s-t",
      type: "system",
      role_name: "TEACHER",
      display_name: "GV",
    };
    bootstrapResolves([teacher], teacher);
    await applyServerRoleChange("TEACHER");
    expect(mocks.toastSuccess).toHaveBeenCalled();
    vi.runAllTimers();
    expect(hrefSetter).toHaveBeenCalledWith("/teacher/schedule");
  });
});
