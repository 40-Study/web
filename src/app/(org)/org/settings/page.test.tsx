/**
 * GD0 W0d: /org/settings — cổng trang (ORG_PROFILE_MANAGE qua GET /auth/me/permissions, thất bại đóng), hồ sơ tổ chức
 * (lưu chỉ trường đã đổi, lỗi kiểm tra ở máy và 400 ERR_VALIDATION), chuyển quyền sở hữu (chỉ vai Chủ tổ chức; gửi yêu
 * cầu qua hộp xác nhận có mật khẩu, huỷ yêu cầu đang chờ, câu lỗi tiếng Việt theo code).
 */

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
  request: vi.fn(),
}));
vi.mock("@/lib/api-client", () => ({
  api,
  refreshSession: vi.fn(),
  suppressRoleChangedEvent: () => () => {},
}));

const toast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
}));
vi.mock("sonner", () => ({ toast }));

import type { QueryClient } from "@tanstack/react-query";
import OrgSettingsPage from "./page";
import { createAppQueryClient } from "@/lib/query-client";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

type Reply = { status: number; data: unknown };
type Handler = (body: unknown) => Reply | Promise<Reply>;

const ok = (data: unknown, status = 200): Reply => ({ status, data: { message: "ok", data } });
const fail = (status: number, code: string): Reply => ({
  status,
  data: { code, message: "x", error: "x" },
});

const PROFILE = {
  id: "org-1",
  name: "Trung tâm A",
  description: "Mô tả cũ",
  status: "active",
  timezone: "Asia/Ho_Chi_Minh",
  updated_at: "2026-12-01T00:00:00Z",
};
const member = (userId: string, name: string, role: string) => ({
  id: `uor-${userId}-${role}`,
  user_id: userId,
  role_id: `r-${role}`,
  status: "active",
  user: { id: userId, user_name: name, full_name: name, email: `${userId}@demo.vn` },
  role: { id: `r-${role}`, name: role },
});
const MEMBERS = [
  member("u-1", "Chủ hiện tại", "ORG_OWNER"),
  member("u-2", "Lan", "ORG_ADMIN"),
  member("u-3", "Minh", "ORG_TEACHER"),
  member("u-4", "Đồng chủ", "ORG_OWNER"),
];
const PENDING = {
  organization_id: "org-1",
  from: { id: "u-1", user_name: "owner" },
  to: { id: "u-2", user_name: "lan", full_name: "Lan" },
  keep_as: "ORG_ADMIN",
  expires_at: "2026-12-05T10:15:00Z",
};

let routes: Record<string, Handler>;
let permissions: string[] | Error;
let hasPassword: boolean;

function setup(overrides: Record<string, Handler> = {}) {
  routes = {
    "GET /organizations/org-1/profile": () => ok(PROFILE),
    "GET /organizations/org-1/ownership-transfer": () => fail(404, "TRANSFER_NOT_FOUND"),
    ...overrides,
  };
}

async function dispatch(method: string, url: string, body?: unknown): Promise<Reply> {
  const handler = routes[`${method} ${url}`];
  if (!handler) throw new Error(`Không mong đợi: ${method} ${url}`);
  return handler(body);
}

function installApi() {
  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions") {
      if (permissions instanceof Error) throw permissions;
      return { data: { message: "ok", data: { permissions } } };
    }
    if (url === "/auth/me")
      return { data: { message: "ok", data: { id: "u-1", has_password: hasPassword } } };
    if (url === "/organizations/org-1")
      return { data: { message: "ok", data: { ...PROFILE, timezone: "Asia/Tokyo" } } };
    if (url === "/organizations/org-1/members")
      return {
        data: { message: "ok", data: { user_organization_roles: MEMBERS, total: MEMBERS.length } },
      };
    const reply = await dispatch("GET", url);
    return { data: reply.data };
  });
  api.request.mockImplementation(
    async (config: { method: string; url: string; data?: unknown }) => {
      const reply = await dispatch(config.method, config.url, config.data);
      return { ...reply, headers: {} };
    }
  );
}

function signIn(
  opts: { role?: string; orgId?: string | null; status?: "authenticated" | "checking" } = {}
) {
  const role = opts.role ?? "ORG_OWNER";
  useAuthStore.setState({
    sessionStatus: opts.status ?? "authenticated",
    isAuthenticated: true,
    user: { id: "u-1" } as never,
    activeRole: role,
    // Vai không gắn tổ chức (orgId null) thì là system role, như store thật (activeOrg suy từ activeUnifiedRole).
    activeUnifiedRole:
      opts.orgId === null
        ? { id: `s-${role}`, type: "system", role_name: role, display_name: role }
        : {
            id: `r-${role}`,
            type: "organization",
            role_name: role,
            organization_id: opts.orgId ?? "org-1",
            display_name: role,
          },
    activeOrg:
      opts.orgId === null ? null : ({ id: opts.orgId ?? "org-1", name: "Trung tâm A" } as never),
  });
}

/** Đặt client của app (createAppQueryClient) cho test cần mặc định thật (toast lỗi mutation). */
let appClient: QueryClient | undefined;
const renderPage = () =>
  renderWithProviders(<OrgSettingsPage />, appClient ? { queryClient: appClient } : undefined);

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  Object.values(toast).forEach((fn) => fn.mockReset());
  appClient = undefined;
  permissions = ["ORG_PROFILE_MANAGE", "ORG_MEMBERS_MANAGE"];
  hasPassword = true;
  setup();
  installApi();
  signIn();
});

describe("/org/settings — cổng trang", () => {
  it("đang kiểm phiên: chỉ hiện trạng thái tải, chưa gọi quyền", () => {
    signIn({ status: "checking" });
    renderPage();
    expect(screen.getByRole("status").textContent).toContain("Đang kiểm tra quyền");
    expect(api.get).not.toHaveBeenCalledWith("/auth/me/permissions");
  });

  it("chưa chọn tổ chức: báo chọn tổ chức", () => {
    signIn({ orgId: null });
    renderPage();
    expect(screen.getByText("Hãy chọn tổ chức để xem cài đặt")).toBeTruthy();
  });

  it("đọc quyền lỗi: báo lỗi kèm thử lại, không hiện form (thất bại đóng)", async () => {
    permissions = new Error("mạng");
    renderPage();
    expect(await screen.findByRole("button", { name: /Thử lại/ })).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Hồ sơ tổ chức" })).toBeNull();
  });

  it("không có quyền sửa hồ sơ: chỉ xem (GET /organizations/:id), không có mã quyền thô", async () => {
    permissions = ["ORG_MEMBERS_MANAGE"];
    signIn({ role: "ORG_ACADEMIC" });
    renderPage();
    expect(await screen.findByText("Tokyo (GMT+9)")).toBeTruthy();
    expect(screen.getByText("Trung tâm A")).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Hồ sơ tổ chức" })).toBeNull();
    expect(document.body.textContent).not.toMatch(/ORG_PROFILE_MANAGE/);
    // Không phải Chủ tổ chức: không có phần chuyển quyền.
    expect(screen.queryByRole("heading", { name: "Chuyển quyền sở hữu" })).toBeNull();
  });

  it("Quản trị tổ chức sửa được hồ sơ nhưng không thấy phần chuyển quyền sở hữu", async () => {
    signIn({ role: "ORG_ADMIN" });
    renderPage();
    expect(await screen.findByRole("form", { name: "Hồ sơ tổ chức" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Chuyển quyền sở hữu" })).toBeNull();
    expect(api.request).not.toHaveBeenCalledWith(
      expect.objectContaining({ url: "/organizations/org-1/ownership-transfer" })
    );
  });
});

describe("/org/settings — hồ sơ tổ chức", () => {
  it("lưu chỉ gửi trường đã đổi rồi báo đã lưu", async () => {
    const put = vi.fn<Handler>(() => ok({ ...PROFILE, name: "Trung tâm B" }));
    setup({ "PUT /organizations/org-1": put });
    renderPage();
    const name = await screen.findByLabelText("Tên tổ chức");
    expect(screen.getByRole("button", { name: "Lưu thay đổi" })).toHaveProperty("disabled", true);
    fireEvent.change(name, { target: { value: "  Trung tâm B " } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith({ name: "Trung tâm B" }));
    expect(await screen.findByText("Đã lưu hồ sơ tổ chức.")).toBeTruthy();
  });

  it("đổi múi giờ gửi tên IANA", async () => {
    const put = vi.fn<Handler>(() => ok(PROFILE));
    setup({ "PUT /organizations/org-1": put });
    renderPage();
    await userEvent.click(await screen.findByRole("combobox", { name: "Múi giờ" }));
    await userEvent.click(screen.getByRole("option", { name: "Tokyo (GMT+9)" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith({ timezone: "Asia/Tokyo" }));
  });

  it("tên quá ngắn: báo lỗi ở ô, không gọi API", async () => {
    const put = vi.fn<Handler>(() => ok(PROFILE));
    setup({ "PUT /organizations/org-1": put });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Tên tổ chức"), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(await screen.findByText("Tên tổ chức cần từ 2 đến 100 ký tự.")).toBeTruthy();
    expect(screen.getByLabelText("Tên tổ chức").getAttribute("aria-invalid")).toBe("true");
    expect(put).not.toHaveBeenCalled();
  });

  it("400 ERR_VALIDATION: câu tiếng Việt, form giữ giá trị", async () => {
    setup({ "PUT /organizations/org-1": () => fail(400, "ERR_VALIDATION") });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Mô tả"), { target: { value: "Mô tả mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Thông tin chưa hợp lệ");
    expect((screen.getByLabelText("Mô tả") as HTMLTextAreaElement).value).toBe("Mô tả mới");
  });
});

describe("/org/settings — chuyển quyền sở hữu", () => {
  it("danh sách người nhận bỏ chính mình và người đã là chủ", async () => {
    renderPage();
    await userEvent.click(await screen.findByRole("combobox", { name: "Người nhận" }));
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Lan (u-2@demo.vn)", "Minh (u-3@demo.vn)"]);
  });

  it("chưa chọn người nhận: báo lỗi, không mở hộp xác nhận", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Chuyển quyền sở hữu" }));
    expect(await screen.findByText("Hãy chọn người nhận quyền sở hữu.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  async function openConfirm(keepLabel?: string) {
    renderPage();
    await userEvent.click(await screen.findByRole("combobox", { name: "Người nhận" }));
    await userEvent.click(screen.getByRole("option", { name: /Minh/ }));
    if (keepLabel) fireEvent.click(screen.getByRole("radio", { name: keepLabel }));
    fireEvent.click(screen.getByRole("button", { name: "Chuyển quyền sở hữu" }));
    return screen.findByRole("dialog");
  }

  it("gửi yêu cầu: cảnh báo không hoàn tác, bắt nhập mật khẩu, gửi đúng body rồi hiện yêu cầu đang chờ", async () => {
    let pending: unknown = null;
    const post = vi.fn<Handler>(() => {
      pending = {
        ...PENDING,
        to: { id: "u-3", user_name: "minh", full_name: "Minh" },
        keep_as: "none",
      };
      return ok(pending, 201);
    });
    setup({
      "POST /organizations/org-1/ownership-transfer": post,
      "GET /organizations/org-1/ownership-transfer": () =>
        pending ? ok(pending) : fail(404, "TRANSFER_NOT_FOUND"),
    });
    const dialog = await openConfirm("Rời vai quản trị");
    expect(within(dialog).getByText(/không thể hoàn tác/)).toBeTruthy();
    const submit = within(dialog).getByRole("button", { name: "Gửi yêu cầu chuyển quyền" });
    await waitFor(() => expect(submit).toHaveProperty("disabled", false));
    fireEvent.click(submit);
    expect(await within(dialog).findByText("Hãy nhập mật khẩu của bạn để xác nhận.")).toBeTruthy();
    expect(post).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Mật khẩu của bạn"), {
      target: { value: "bí-mật" },
    });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith({
        target_user_id: "u-3",
        keep_as: "none",
        password: "bí-mật",
      })
    );
    expect(await screen.findByText(/Đang chờ/)).toBeTruthy();
    expect(screen.getByText("Minh")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["ERR_INVALID_PASSWORD", 400, "Mật khẩu không đúng."],
    [
      "TRANSFER_TARGET_UNVERIFIED",
      400,
      "Người nhận chưa xác minh email nên chưa nhận được quyền sở hữu.",
    ],
    [
      "ORG_OWNER_ONLY",
      403,
      "Chỉ Chủ tổ chức mới chuyển hoặc huỷ chuyển quyền sở hữu của tổ chức này.",
    ],
    ["PLATFORM_FEE_EXPIRED", 403, "Tổ chức đã hết hạn phí sàn. Hãy gia hạn phí sàn rồi thử lại."],
    ["ORG_NOT_ACTIVE", 409, "Tổ chức đang không hoạt động nên chưa chuyển quyền sở hữu được."],
    ["ERR_PASSWORD_REQUIRED", 400, "Hãy nhập mật khẩu của bạn để xác nhận."],
    ["ORG_DEFAULT_ROLE_MISSING", 409, /Tổ chức đang thiếu vai mặc định/],
    ["ERR_SERVICE_UNAVAILABLE", 503, "Hệ thống đang tạm gián đoạn. Hãy thử lại sau ít phút."],
    ["INVALID_ORGANIZATION_ID", 400, /Liên kết tổ chức không hợp lệ/],
    [
      "ERR_OTP_UNAVAILABLE",
      503,
      "Hệ thống mã xác nhận đang tạm gián đoạn. Hãy thử lại sau ít phút.",
    ],
  ] as [string, number, string | RegExp][])(
    "lỗi %s: câu tiếng Việt trong hộp xác nhận",
    async (code, status, message) => {
      setup({ "POST /organizations/org-1/ownership-transfer": () => fail(status, code) });
      const dialog = await openConfirm();
      fireEvent.change(within(dialog).getByLabelText("Mật khẩu của bạn"), {
        target: { value: "pw" },
      });
      const submit = within(dialog).getByRole("button", { name: "Gửi yêu cầu chuyển quyền" });
      await waitFor(() => expect(submit).toHaveProperty("disabled", false));
      fireEvent.click(submit);
      expect(await within(dialog).findByText(message)).toBeTruthy();
    }
  );

  it("429 ERR_RATE_LIMITED: nói rõ thời gian chờ theo retry_after", async () => {
    setup({
      "POST /organizations/org-1/ownership-transfer": () => ({
        status: 429,
        data: { code: "ERR_RATE_LIMITED", message: "x", retry_after: 600 },
      }),
    });
    const dialog = await openConfirm();
    fireEvent.change(within(dialog).getByLabelText("Mật khẩu của bạn"), {
      target: { value: "pw" },
    });
    const submit = within(dialog).getByRole("button", { name: "Gửi yêu cầu chuyển quyền" });
    await waitFor(() => expect(submit).toHaveProperty("disabled", false));
    fireEvent.click(submit);
    expect(
      await within(dialog).findByText("Bạn đã gửi quá nhiều yêu cầu. Hãy thử lại sau 10 phút.")
    ).toBeTruthy();
  });

  const OTP_SENT: Reply = {
    status: 202,
    data: {
      code: "INITIATOR_OTP_SENT",
      message: "Đã gửi mã xác nhận tới email của bạn. Nhập mã để gửi yêu cầu chuyển quyền sở hữu.",
    },
  };

  /** Bấm nút chính của hộp thoại khi nó đã bật (chờ /auth/me). */
  async function clickPrimary(dialog: HTMLElement, name: string) {
    const button = within(dialog).getByRole("button", { name });
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    fireEvent.click(button);
  }

  it("tài khoản OAuth: bước 1 xin mã (202), bước 2 gửi kèm initiator_otp; sai mã, mã hết hạn, gửi lại mã", async () => {
    hasPassword = false;
    appClient = createAppQueryClient();
    const replies: Reply[] = [
      OTP_SENT, // bước 1
      fail(400, "ERR_INVALID_OTP"), // sai mã
      fail(400, "ERR_OTP_EXPIRED"), // mã hết hạn
      OTP_SENT, // gửi lại mã
      ok(PENDING, 201), // đúng mã
    ];
    const post = vi.fn<Handler>(() => replies.shift() ?? fail(500, "X"));
    setup({ "POST /organizations/org-1/ownership-transfer": post });
    const dialog = await openConfirm();
    expect(within(dialog).queryByLabelText("Mật khẩu của bạn")).toBeNull();
    expect(within(dialog).getByText(/dùng 2 lần cho mỗi lần chuyển quyền/)).toBeTruthy();

    await clickPrimary(dialog, "Gửi mã xác nhận");
    await waitFor(() =>
      expect(post).toHaveBeenLastCalledWith({ target_user_id: "u-3", keep_as: "ORG_ADMIN" })
    );
    const otp = await within(dialog).findByLabelText("Mã xác nhận gửi tới email của bạn");
    expect(otp.getAttribute("autocomplete")).toBe("one-time-code");
    expect(otp.getAttribute("inputmode")).toBe("numeric");
    expect(within(dialog).getByRole("status").textContent).toContain(
      "Đã gửi mã xác nhận tới email"
    );
    await waitFor(() => expect(document.activeElement).toBe(otp));

    // Chưa đủ 6 chữ số: không gọi API.
    fireEvent.change(otp, { target: { value: "12" } });
    await clickPrimary(dialog, "Gửi yêu cầu chuyển quyền");
    expect(await within(dialog).findByText("Mã xác nhận gồm đúng 6 chữ số.")).toBeTruthy();
    expect(post).toHaveBeenCalledTimes(1);

    fireEvent.change(otp, { target: { value: "111111" } });
    await clickPrimary(dialog, "Gửi yêu cầu chuyển quyền");
    expect(
      await within(dialog).findByText("Mã xác nhận không đúng. Hãy kiểm tra email và nhập lại.")
    ).toBeTruthy();
    expect(post).toHaveBeenLastCalledWith({
      target_user_id: "u-3",
      keep_as: "ORG_ADMIN",
      initiator_otp: "111111",
    });
    expect(otp.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(otp);

    fireEvent.change(otp, { target: { value: "222222" } });
    await clickPrimary(dialog, "Gửi yêu cầu chuyển quyền");
    expect(await within(dialog).findByText(/Mã xác nhận đã hết hạn/)).toBeTruthy();
    expect((otp as HTMLInputElement).value).toBe("");

    fireEvent.click(within(dialog).getByRole("button", { name: "Gửi lại mã" }));
    expect(await within(dialog).findByText(/Đã gửi mã mới tới email của bạn/)).toBeTruthy();
    expect(post).toHaveBeenLastCalledWith({ target_user_id: "u-3", keep_as: "ORG_ADMIN" });

    fireEvent.change(otp, { target: { value: "333333" } });
    await clickPrimary(dialog, "Gửi yêu cầu chuyển quyền");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(post).toHaveBeenLastCalledWith({
      target_user_id: "u-3",
      keep_as: "ORG_ADMIN",
      initiator_otp: "333333",
    });
    expect(toast.error).not.toHaveBeenCalled();
    // Mã không nằm lại trong MutationCache.
    const leaked = appClient
      .getMutationCache()
      .getAll()
      .some((m) => JSON.stringify(m.state.variables ?? null).includes("333333"));
    expect(leaked).toBe(false);
  });

  it("tài khoản OAuth nhập sai quá nhiều lần (429 ERR_OTP_TOO_MANY_ATTEMPTS): báo mã đã bị huỷ, mời gửi lại", async () => {
    hasPassword = false;
    const replies: Reply[] = [OTP_SENT, fail(429, "ERR_OTP_TOO_MANY_ATTEMPTS")];
    setup({ "POST /organizations/org-1/ownership-transfer": () => replies.shift()! });
    const dialog = await openConfirm();
    await clickPrimary(dialog, "Gửi mã xác nhận");
    const otp = await within(dialog).findByLabelText("Mã xác nhận gửi tới email của bạn");
    fireEvent.change(otp, { target: { value: "999999" } });
    await clickPrimary(dialog, "Gửi yêu cầu chuyển quyền");
    expect(
      await within(dialog).findByText(/nhập sai mã quá nhiều lần nên mã đã bị huỷ/)
    ).toBeTruthy();
    expect((otp as HTMLInputElement).value).toBe("");
  });

  it("429 ERR_RATE_LIMITED có câu của máy chủ: hiện nguyên câu đó (nói đúng giới hạn nào)", async () => {
    const serverMessage = "Bạn đã gửi quá 5 yêu cầu chuyển quyền trong 15 phút. Hãy thử lại sau.";
    setup({
      "POST /organizations/org-1/ownership-transfer": () => ({
        status: 429,
        data: { code: "ERR_RATE_LIMITED", message: serverMessage, retry_after: 300 },
      }),
    });
    const dialog = await openConfirm();
    fireEvent.change(within(dialog).getByLabelText("Mật khẩu của bạn"), {
      target: { value: "pw" },
    });
    await clickPrimary(dialog, "Gửi yêu cầu chuyển quyền");
    expect(await within(dialog).findByText(serverMessage)).toBeTruthy();
  });

  it("backend vẫn đòi mật khẩu (ERR_PASSWORD_REQUIRED) dù /auth/me báo không có: hiện ô mật khẩu", async () => {
    hasPassword = false;
    const post = vi.fn<Handler>(() => fail(400, "ERR_PASSWORD_REQUIRED"));
    setup({ "POST /organizations/org-1/ownership-transfer": post });
    const dialog = await openConfirm();
    await clickPrimary(dialog, "Gửi mã xác nhận");
    const field = await within(dialog).findByLabelText("Mật khẩu của bạn");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByText("Hãy nhập mật khẩu của bạn để xác nhận.")).toBeTruthy();
  });

  it("lỗi gửi yêu cầu với client của app: chỉ báo trong hộp thoại (không toast trùng), mật khẩu không nằm lại trong MutationCache, có ghi chú giới hạn", async () => {
    appClient = createAppQueryClient();
    setup({
      "POST /organizations/org-1/ownership-transfer": () => fail(400, "ERR_INVALID_PASSWORD"),
    });
    const dialog = await openConfirm();
    expect(
      within(dialog).getByText(
        /tối đa 3 lần\s+cho mỗi tổ chức và 5 lần cho tài khoản của bạn trong 15 phút/
      )
    ).toBeTruthy();
    const field = within(dialog).getByLabelText("Mật khẩu của bạn");
    expect(field.getAttribute("name")).toBe("password");
    expect(field.getAttribute("autocomplete")).toBe("current-password");
    fireEvent.change(field, { target: { value: "sai-mat-khau" } });
    const submit = within(dialog).getByRole("button", { name: "Gửi yêu cầu chuyển quyền" });
    await waitFor(() => expect(submit).toHaveProperty("disabled", false));
    fireEvent.click(submit);
    expect(await within(dialog).findByText("Mật khẩu không đúng.")).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
    const leaked = appClient
      .getMutationCache()
      .getAll()
      .some((m) => JSON.stringify(m.state.variables ?? null).includes("sai-mat-khau"));
    expect(leaked).toBe(false);
  });

  it("lưu hồ sơ lỗi với client của app: không toast trùng", async () => {
    appClient = createAppQueryClient();
    setup({ "PUT /organizations/org-1": () => fail(400, "ERR_VALIDATION") });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Tên tổ chức"), { target: { value: "Tên mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Thông tin chưa hợp lệ");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("yêu cầu đang chờ: nút sao chép liên kết đầy đủ cho người nhận", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    setup({ "GET /organizations/org-1/ownership-transfer": () => ok(PENDING) });
    renderPage();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sao chép liên kết cho người nhận" })
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/ownership-transfer/accept?org=org-1`
      )
    );
    expect(await screen.findByText("Đã sao chép liên kết.")).toBeTruthy();
    expect(screen.getByText(/mở liên kết trong email/)).toBeTruthy();
  });

  it("huỷ lỗi với client của app: không toast trùng", async () => {
    appClient = createAppQueryClient();
    setup({
      "GET /organizations/org-1/ownership-transfer": () => ok(PENDING),
      "DELETE /organizations/org-1/ownership-transfer": () => fail(403, "ORG_OWNER_ONLY"),
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Huỷ yêu cầu" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tên có khoảng trắng thừa sẵn trên máy chủ: chưa sửa gì thì không coi là đã đổi", async () => {
    setup({ "GET /organizations/org-1/profile": () => ok({ ...PROFILE, name: "Trung tâm A " }) });
    renderPage();
    await screen.findByLabelText("Tên tổ chức");
    expect(screen.getByRole("button", { name: "Lưu thay đổi" })).toHaveProperty("disabled", true);
  });

  it("đang có yêu cầu: hiện người nhận, huỷ gọi DELETE rồi quay về form", async () => {
    let pending: unknown = PENDING;
    const del = vi.fn<Handler>(() => {
      pending = null;
      return { status: 200, data: { message: "Đã huỷ", declined: false } };
    });
    setup({
      "GET /organizations/org-1/ownership-transfer": () =>
        pending ? ok(pending) : fail(404, "TRANSFER_NOT_FOUND"),
      "DELETE /organizations/org-1/ownership-transfer": del,
    });
    renderPage();
    expect(await screen.findByText(/Đang chờ/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sao chép liên kết cho người nhận" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Huỷ yêu cầu" }));
    await waitFor(() => expect(del).toHaveBeenCalled());
    expect(await screen.findByRole("combobox", { name: "Người nhận" })).toBeTruthy();
  });

  it("huỷ lỗi TRANSFER_NOT_FOUND: báo yêu cầu không còn", async () => {
    setup({
      "GET /organizations/org-1/ownership-transfer": () => ok(PENDING),
      "DELETE /organizations/org-1/ownership-transfer": () => fail(404, "TRANSFER_NOT_FOUND"),
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Huỷ yêu cầu" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Không còn yêu cầu chuyển quyền nào đang chờ"
    );
  });
});
