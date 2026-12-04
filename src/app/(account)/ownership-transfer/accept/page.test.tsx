/**
 * GD0 W0d: /ownership-transfer/accept — người nhận nhập mã 6 chữ số. Thành công: làm mới phiên (chặn sự kiện đổi vai chung
 * trong lúc đó), chuyển sang vai Chủ tổ chức của đúng tổ chức. Sai mã: báo tại ô, nhập lại được. Hết lượt / yêu cầu không
 * còn: thay form bằng thông báo. Từ chối gọi DELETE. Không có ?org: dò yêu cầu đang chờ trên các tổ chức của người dùng.
 */

import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
  request: vi.fn(),
}));
const session = vi.hoisted(() => ({
  refreshSession: vi.fn(),
  release: vi.fn(),
  suppress: vi.fn(),
  bootstrap: vi.fn(),
  search: new URLSearchParams("org=org-1"),
}));
vi.mock("@/lib/api-client", () => ({
  api,
  refreshSession: session.refreshSession,
  suppressRoleChangedEvent: session.suppress,
}));
vi.mock("@/components/providers/auth-session", () => ({ bootstrapAuthSession: session.bootstrap }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/ownership-transfer/accept",
  useSearchParams: () => session.search,
}));

import AcceptOwnershipTransferPage from "./page";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

type Reply = { status: number; data: unknown };
const ok = (data: unknown, status = 200): Reply => ({ status, data: { message: "ok", data } });
const fail = (status: number, code: string): Reply => ({
  status,
  data: { code, message: "x", error: "x" },
});

const PENDING = {
  organization_id: "org-1",
  from: { id: "u-owner", user_name: "owner", full_name: "Chủ cũ" },
  to: { id: "u-me", user_name: "me", full_name: "Tôi" },
  keep_as: "ORG_ADMIN",
  expires_at: "2026-12-05T10:15:00Z",
};
const ROLES_BEFORE = [
  { id: "sys-teacher", type: "system", role_name: "TEACHER", display_name: "Giảng viên" },
  {
    id: "r-teacher",
    type: "organization",
    role_name: "ORG_TEACHER",
    organization_id: "org-1",
    organization_name: "Trung tâm A",
    display_name: "Giảng viên",
  },
];
const OWNER_ROLE = {
  id: "r-owner",
  type: "organization",
  role_name: "ORG_OWNER",
  organization_id: "org-1",
  organization_name: "Trung tâm A",
  display_name: "Chủ tổ chức",
};

let transferReply: () => Reply;
let acceptReply: (body: unknown) => Reply;
let deleteReply: () => Reply;
let rolesNow: object[];

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  session.refreshSession.mockReset().mockResolvedValue(undefined);
  session.release.mockReset();
  session.suppress.mockReset().mockReturnValue(session.release);
  session.bootstrap.mockReset().mockResolvedValue("authenticated");
  session.search = new URLSearchParams("org=org-1");
  transferReply = () => ok(PENDING);
  acceptReply = () => ok({ ...PENDING });
  deleteReply = () => ({
    status: 200,
    data: { message: "Đã từ chối nhận quyền sở hữu tổ chức.", declined: true },
  });
  rolesNow = ROLES_BEFORE;

  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/my-roles") return { data: { message: "ok", data: { roles: rolesNow } } };
    throw new Error(`GET không mong đợi: ${url}`);
  });
  api.post.mockImplementation(async (url: string) => {
    if (url === "/auth/switch-role")
      return {
        data: {
          message: "ok",
          data: { completed: true, access_token: "t", active_role: OWNER_ROLE },
        },
      };
    throw new Error(`POST không mong đợi: ${url}`);
  });
  api.request.mockImplementation(
    async (config: { method: string; url: string; data?: unknown }) => {
      const key = `${config.method} ${config.url}`;
      let reply: Reply;
      if (key === "GET /organizations/org-1/ownership-transfer") reply = transferReply();
      else if (key === "POST /organizations/org-1/ownership-transfer/accept")
        reply = acceptReply(config.data);
      else if (key === "DELETE /organizations/org-1/ownership-transfer") reply = deleteReply();
      else if (key === "GET /organizations/org-2/ownership-transfer")
        reply = fail(404, "TRANSFER_NOT_FOUND");
      else throw new Error(`Không mong đợi: ${key}`);
      return { ...reply, headers: {} };
    }
  );

  useAuthStore.setState({
    sessionStatus: "authenticated",
    isAuthenticated: true,
    user: { id: "u-me" } as never,
    activeRole: "TEACHER",
    activeUnifiedRole: ROLES_BEFORE[0] as never,
    roles: ROLES_BEFORE as never,
  });
});

const renderPage = () => renderWithProviders(<AcceptOwnershipTransferPage />);

async function enterOtp(value: string) {
  const input = await screen.findByLabelText("Mã xác nhận");
  fireEvent.change(input, { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Nhận quyền sở hữu" }));
  return input;
}

describe("/ownership-transfer/accept", () => {
  it("ô mã có nhãn, gợi ý tự điền mã một lần và bàn phím số", async () => {
    renderPage();
    const input = await screen.findByLabelText("Mã xác nhận");
    expect(input.getAttribute("autocomplete")).toBe("one-time-code");
    expect(input.getAttribute("inputmode")).toBe("numeric");
    expect(screen.getByText(/Chủ cũ/)).toBeTruthy();
    expect(screen.getByText(/Trung tâm A/)).toBeTruthy();
  });

  it("mã chưa đủ 6 chữ số: báo lỗi, không gọi API; chữ cái bị bỏ", async () => {
    renderPage();
    const input = await enterOtp("12a34");
    expect((input as HTMLInputElement).value).toBe("1234");
    expect(await screen.findByText("Mã xác nhận gồm đúng 6 chữ số.")).toBeTruthy();
    expect(api.request).not.toHaveBeenCalledWith(expect.objectContaining({ method: "POST" }));
  });

  it("đúng mã: gửi otp, làm mới phiên khi đang chặn sự kiện đổi vai, chuyển sang vai Chủ tổ chức", async () => {
    acceptReply = (body) => {
      expect(body).toEqual({ otp: "123456" });
      // Sau khi nhận: backend đã gán ORG_OWNER.
      rolesNow = [...ROLES_BEFORE, OWNER_ROLE];
      return ok(PENDING);
    };
    session.refreshSession.mockImplementation(async () => {
      expect(session.suppress).toHaveBeenCalled();
      expect(session.release).not.toHaveBeenCalled();
    });
    renderPage();
    await enterOtp("123456");
    expect(await screen.findByText("Bạn đã là Chủ tổ chức của Trung tâm A")).toBeTruthy();
    expect(session.refreshSession).toHaveBeenCalledTimes(1);
    expect(api.post).toHaveBeenCalledWith("/auth/switch-role", {
      role_id: "r-owner",
      role_type: "organization",
      organization_id: "org-1",
    });
    expect(useAuthStore.getState().activeRole).toBe("ORG_OWNER");
    expect(session.bootstrap).toHaveBeenCalledWith(true);
    expect(session.release).toHaveBeenCalled();
  });

  it("làm mới phiên bị từ chối: báo đã nhận quyền và mời đăng nhập lại", async () => {
    session.refreshSession.mockRejectedValue(new Error("refresh từ chối"));
    renderPage();
    await enterOtp("123456");
    expect(await screen.findByRole("link", { name: "Đăng nhập lại" })).toBeTruthy();
    expect(api.post).not.toHaveBeenCalledWith("/auth/switch-role", expect.anything());
    expect(session.release).toHaveBeenCalled();
  });

  it("sai mã: báo tại ô, form còn để nhập lại, nhả chặn sự kiện", async () => {
    acceptReply = () => fail(400, "ERR_INVALID_OTP");
    renderPage();
    const input = await enterOtp("000000");
    expect(
      await screen.findByText("Mã xác nhận không đúng. Hãy kiểm tra email và nhập lại.")
    ).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("button", { name: "Nhận quyền sở hữu" })).toBeTruthy();
    expect(session.refreshSession).not.toHaveBeenCalled();
    expect(session.release).toHaveBeenCalled();
  });

  it("hết lượt (429 ERR_OTP_TOO_MANY_ATTEMPTS): thay form bằng thông báo yêu cầu đã huỷ", async () => {
    acceptReply = () => fail(429, "ERR_OTP_TOO_MANY_ATTEMPTS");
    renderPage();
    await enterOtp("999999");
    expect(await screen.findByText(/nhập sai mã quá 5 lần nên yêu cầu đã bị huỷ/)).toBeTruthy();
    expect(screen.queryByLabelText("Mã xác nhận")).toBeNull();
  });

  it("yêu cầu dành cho người khác: không có ô nhập mã", async () => {
    transferReply = () =>
      ok({ ...PENDING, to: { id: "u-x", user_name: "x", full_name: "Người khác" } });
    renderPage();
    expect(await screen.findByText("Yêu cầu này dành cho người khác")).toBeTruthy();
    expect(screen.queryByLabelText("Mã xác nhận")).toBeNull();
  });

  it("không có yêu cầu (404 TRANSFER_NOT_FOUND): trạng thái trống, không phải lỗi", async () => {
    transferReply = () => fail(404, "TRANSFER_NOT_FOUND");
    renderPage();
    expect(await screen.findByText("Không có yêu cầu nào đang chờ")).toBeTruthy();
  });

  it("từ chối: hỏi lại rồi gọi DELETE", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Từ chối" }));
    expect(await screen.findByText("Đã từ chối yêu cầu")).toBeTruthy();
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "DELETE", url: "/organizations/org-1/ownership-transfer" })
    );
  });

  it("từ chối bị 403 ORG_OWNER_ONLY (không còn là người nhận): báo trong hộp thoại", async () => {
    deleteReply = () => fail(403, "ORG_OWNER_ONLY");
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Từ chối" }));
    expect(
      await within(dialog).findByText(
        "Bạn không có quyền xác nhận yêu cầu chuyển quyền của tổ chức này."
      )
    ).toBeTruthy();
  });

  it("không có ?org: liệt kê yêu cầu đang chờ mình trên các tổ chức", async () => {
    session.search = new URLSearchParams();
    rolesNow = [
      ...ROLES_BEFORE,
      {
        id: "r-t2",
        type: "organization",
        role_name: "ORG_TEACHER",
        organization_id: "org-2",
        organization_name: "Trung tâm B",
        display_name: "GV",
      },
    ];
    renderPage();
    const link = await screen.findByRole("link", { name: "Nhập mã xác nhận" });
    expect(link.getAttribute("href")).toBe("/ownership-transfer/accept?org=org-1");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });
});
