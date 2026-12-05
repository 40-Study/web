/**
 * GD1 W1c: nút "Tạo lớp" ở /org/classes — chỉ hiện với ORG_CLASSES_MANAGE, tổ chức quá hạn phí sàn thì khoá kèm lời giải
 * thích, tạo lớp gửi POST /classes kèm organization_id của tổ chức đang chọn rồi làm mới danh sách và mở trang lớp, lỗi
 * 403/400/PLATFORM_FEE_EXPIRED báo bằng câu tiếng Việt.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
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
vi.mock("@/lib/api-client", () => ({ api }));

const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn() }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const state = vi.hoisted(() => ({
  status: "ready" as "ready" | "loading" | "error" | "none",
  orgId: "org-1",
  perms: [] as string[],
  ownerType: "ORG" as "ORG" | "TEACHER" | null,
  locked: false,
}));
vi.mock("@/hooks/queries/use-org-permissions", () => ({
  // Giống hook thật: ngoài trạng thái `ready` thì không có quyền nào (thất bại đóng).
  useOrgPermissions: () => ({
    status: state.status,
    permissions: state.status === "ready" ? state.perms : [],
    hasAny: (list: readonly string[]) => state.status === "ready" && list.some((p) => state.perms.includes(p)),
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/queries/use-platform-fee", async (importOriginal) => ({
  platformFeeKeys: (await importOriginal<typeof import("@/hooks/queries/use-platform-fee")>()).platformFeeKeys,
  usePlatformFeeScope: () => ({ ownerType: state.ownerType }),
  useMyPlatformFee: () => ({ data: { subscription: { locked: state.locked } } }),
  useOrgFeeLocked: () => state.ownerType === "ORG" && state.locked,
}));
vi.mock("@/hooks/queries/use-org-area", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/queries/use-org-area")>()),
  useActiveOrgId: () => state.orgId,
}));

import { OrgClassCreateAction } from "./org-class-create";
import { describeOrgClassCreateError } from "../_lib/org-class-create";
import { orgAreaKeys } from "@/hooks/queries/use-org-area";
import { classKeys } from "@/hooks/queries/use-classes";
import { BusinessApiError } from "@/services/business-request";
import { platformFeeKeys } from "@/hooks/queries/use-platform-fee";
import { ApiError, NetworkError } from "@/lib/errors";
import { NETWORK_ERROR_MESSAGE } from "@/lib/error-messages";
import { renderWithProviders } from "@/test/utils";

type Reply = { status: number; data: unknown };
let reply: Reply;

beforeEach(() => {
  state.status = "ready";
  state.orgId = "org-1";
  state.perms = ["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE"];
  state.ownerType = "ORG";
  state.locked = false;
  nav.push.mockReset();
  toast.success.mockReset();
  api.request.mockReset();
  reply = { status: 201, data: { message: "ok", data: { id: "class-9", name: "Lớp A" } } };
  api.request.mockImplementation(async () => ({ ...reply, headers: {} }));
  api.get.mockReset();
  api.get.mockImplementation(async (url: string) => {
    if (url === "/organizations/org-1/members")
      return { data: { message: "ok", data: { user_organization_roles: MEMBERS, total: MEMBERS.length } } };
    throw new Error(`Không mong đợi: GET ${url}`);
  });
});

const member = (userId: string, name: string, role: string) => ({
  id: `uor-${userId}-${role}`,
  user_id: userId,
  role_id: `r-${role}`,
  status: "active",
  user: { id: userId, user_name: name, full_name: name, email: `${userId}@demo.vn` },
  role: { id: `r-${role}`, name: role },
});
const MEMBERS = [member("u-1", "Chủ", "ORG_OWNER"), member("u-2", "Minh", "ORG_TEACHER"), member("u-3", "Lan", "ORG_ACCOUNTANT")];

const openDialog = () => fireEvent.click(screen.getByRole("button", { name: "Tạo lớp" }));
const submit = () => fireEvent.click(screen.getAllByRole("button", { name: "Tạo lớp" }).at(-1)!);

describe("cổng nút Tạo lớp", () => {
  it("có ORG_CLASSES_MANAGE: hiện nút", () => {
    renderWithProviders(<OrgClassCreateAction />);
    expect(screen.getByRole("button", { name: "Tạo lớp" }).getAttribute("aria-disabled")).toBeNull();
  });

  it("chỉ có ORG_CLASSES_VIEW: không hiện nút", () => {
    state.perms = ["ORG_CLASSES_VIEW"];
    renderWithProviders(<OrgClassCreateAction />);
    expect(screen.queryByRole("button", { name: "Tạo lớp" })).toBeNull();
  });

  it("tổ chức quá hạn phí sàn: nút bị khoá và có lời giải thích", () => {
    state.locked = true;
    renderWithProviders(<OrgClassCreateAction />);
    const button = screen.getByRole("button", { name: "Tạo lớp" });
    // aria-disabled (không phải disabled): vẫn focus được bằng bàn phím; bấm không mở hộp.
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
    const hint = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toMatch(/quá hạn phí sàn/);
  });

  it.each(["loading", "error", "none"] as const)("quyền đang %s: không hiện nút (thất bại đóng)", (status) => {
    state.status = status;
    renderWithProviders(<OrgClassCreateAction />);
    expect(screen.queryByRole("button", { name: "Tạo lớp" })).toBeNull();
  });

  it("chưa chọn tổ chức: không hiện nút", () => {
    state.orgId = "";
    renderWithProviders(<OrgClassCreateAction />);
    expect(screen.queryByRole("button", { name: "Tạo lớp" })).toBeNull();
  });

  it("phí sàn của giảng viên (không phải tổ chức) không khoá nút này", () => {
    state.ownerType = "TEACHER";
    state.locked = true;
    renderWithProviders(<OrgClassCreateAction />);
    expect(screen.getByRole("button", { name: "Tạo lớp" }).getAttribute("aria-disabled")).toBeNull();
  });
});

describe("tạo lớp", () => {
  it("gửi POST /classes kèm organization_id, làm mới danh sách lớp tổ chức rồi mở trang lớp", async () => {
    const { queryClient } = renderWithProviders(<OrgClassCreateAction />);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    openDialog();
    fireEvent.change(screen.getByLabelText("Tên lớp"), { target: { value: "  Lớp A  " } });
    fireEvent.change(screen.getByLabelText("Số học viên tối đa"), { target: { value: "30" } });
    submit();

    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/org/classes/class-9"));
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "POST",
        url: "/classes",
        data: {
          name: "Lớp A",
          description: undefined,
          max_students: 30,
          primary_teacher_id: undefined,
          organization_id: "org-1",
        },
      })
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: orgAreaKeys.classesOf("org-1") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: classKeys.mine() });
    expect(toast.success).toHaveBeenCalled();
  });

  it("tên trống hoặc sĩ số sai: báo ở máy, không gọi API", () => {
    renderWithProviders(<OrgClassCreateAction />);
    openDialog();
    fireEvent.change(screen.getByLabelText("Số học viên tối đa"), { target: { value: "0" } });
    submit();
    screen.getByText("Hãy nhập tên lớp.");
    screen.getByText(/Nhập số nguyên lớn hơn 0/);
    expect(api.request).not.toHaveBeenCalled();
  });

  it("403 PLATFORM_FEE_EXPIRED: câu phí sàn, làm mới phí sàn, nút khoá sau khi đóng hộp, không chuyển trang", async () => {
    reply = { status: 403, data: { code: "PLATFORM_FEE_EXPIRED", message: "platform fee expired" } };
    const { queryClient } = renderWithProviders(<OrgClassCreateAction />);
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    openDialog();
    fireEvent.change(screen.getByLabelText("Tên lớp"), { target: { value: "Lớp A" } });
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/quá hạn phí sàn/);
    expect(nav.push).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [...platformFeeKeys.all, "my"] });

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const button = screen.getByRole("button", { name: "Tạo lớp" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("đang gửi: không gửi lần hai, không đóng được hộp (Huỷ khoá, Esc bỏ qua)", async () => {
    api.request.mockImplementation(() => new Promise(() => {}));
    renderWithProviders(<OrgClassCreateAction />);
    openDialog();
    fireEvent.change(screen.getByLabelText("Tên lớp"), { target: { value: "Lớp A" } });
    submit();
    await waitFor(() => expect((screen.getByRole("button", { name: "Huỷ" }) as HTMLButtonElement).disabled).toBe(true));
    submit();
    fireEvent.submit(screen.getByLabelText("Tên lớp").closest("form")!);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(api.request).toHaveBeenCalledTimes(1);
  });
});

describe("chọn giảng viên chính", () => {
  it("không có ORG_MEMBERS_MANAGE: chỉ có lời hướng dẫn gán sau, không gọi API thành viên", () => {
    renderWithProviders(<OrgClassCreateAction />);
    openDialog();
    expect(screen.queryByRole("combobox", { name: "Giảng viên chính" })).toBeNull();
    screen.getByText(/lớp chưa có giảng viên và gán sau ở trang lớp/);
    expect(api.get).not.toHaveBeenCalled();
  });

  it("chỉ liệt kê thành viên vai Giảng viên, mặc định chưa chọn; chọn thì gửi primary_teacher_id", async () => {
    state.perms = ["ORG_CLASSES_MANAGE", "ORG_MEMBERS_MANAGE"];
    renderWithProviders(<OrgClassCreateAction />);
    openDialog();
    const picker = await screen.findByRole("combobox", { name: "Giảng viên chính" });
    expect(picker.textContent).toMatch("Chưa chọn — gán sau");
    await waitFor(() => expect((picker as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(picker);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Chưa chọn — gán sau",
      "Minh (u-2@demo.vn)",
    ]);
    await userEvent.click(screen.getByRole("option", { name: /Minh/ }));
    fireEvent.change(screen.getByLabelText("Tên lớp"), { target: { value: "Lớp A" } });
    submit();
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/org/classes/class-9"));
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ primary_teacher_id: "u-2", organization_id: "org-1" }) })
    );
  });

  it("400 INVALID_PRIMARY_TEACHER: câu lỗi nằm dưới ô giảng viên", async () => {
    state.perms = ["ORG_CLASSES_MANAGE", "ORG_MEMBERS_MANAGE"];
    reply = { status: 400, data: { code: "INVALID_PRIMARY_TEACHER", message: "invalid primary teacher" } };
    renderWithProviders(<OrgClassCreateAction />);
    openDialog();
    const picker = await screen.findByRole("combobox", { name: "Giảng viên chính" });
    await waitFor(() => expect((picker as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(picker);
    await userEvent.click(screen.getByRole("option", { name: /Minh/ }));
    fireEvent.change(screen.getByLabelText("Tên lớp"), { target: { value: "Lớp A" } });
    submit();
    const alert = await screen.findByText(/không còn là giảng viên đang hoạt động/);
    expect(picker.getAttribute("aria-invalid")).toBe("true");
    expect(picker.getAttribute("aria-describedby")).toContain(alert.id);
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("describeOrgClassCreateError (theo code, GD1 B1c)", () => {
  const err = (status: number, code: string, message = "x") =>
    new BusinessApiError(status, code, message, undefined, undefined, { code, message });
  const msg = (e: unknown) => describeOrgClassCreateError(e).message;

  it.each(["NOT_ORG_MEMBER", "NOT_TEACHER"])("403 %s: không có quyền tạo lớp ở tổ chức", (code) => {
    expect(msg(err(403, code, "forbidden"))).toBe(
      "Bạn không có quyền tạo lớp trong tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức."
    );
  });

  it("INVALID_PRIMARY_TEACHER và PRIMARY_TEACHER_FORBIDDEN gắn vào ô giảng viên", () => {
    expect(describeOrgClassCreateError(err(400, "INVALID_PRIMARY_TEACHER")).field).toBe("teacher");
    expect(describeOrgClassCreateError(err(403, "PRIMARY_TEACHER_FORBIDDEN"))).toEqual({
      field: "teacher",
      message: expect.stringMatching(/không có quyền chọn giảng viên chính/),
    });
  });

  it("400 ORG_NOT_FOUND", () => {
    expect(msg(err(400, "ORG_NOT_FOUND"))).toMatch(/Không tìm thấy tổ chức/);
  });

  it("400 ERR_VALIDATION: câu kiểm tra dữ liệu", () => {
    expect(msg(err(400, "ERR_VALIDATION", "Validation failed"))).toMatch(/Thông tin lớp chưa hợp lệ/);
  });

  it("400 không rõ code: bảo tải lại trang", () => {
    expect(msg(err(400, "UNKNOWN", "Failed to create class"))).toBe("Chưa tạo được lớp, hãy tải lại trang và thử lại.");
  });

  it("không đọc message tiếng Anh: 403 không code vẫn là câu thiếu quyền", () => {
    expect(msg(err(403, "UNKNOWN", "forbidden: only teachers can create classes"))).toMatch(/không có quyền tạo lớp/);
  });

  it("PLATFORM_FEE_EXPIRED", () => {
    expect(msg(err(403, "PLATFORM_FEE_EXPIRED"))).toMatch(/quá hạn phí sàn/);
  });

  it.each([
    [404, "UNKNOWN", "organization not found"],
    [409, "UNKNOWN", "duplicate key value violates unique constraint"],
  ])("BusinessApiError %i tiếng Anh -> câu tiếng Việt", (status, code, message) => {
    const text = msg(err(status, code, message));
    expect(text).not.toContain(message);
    expect(text).toMatch(/[ạảãàáâậầấẩẫăắằặẳẵêếềệểễôốồộổỗơớờợởỡưứừựửữđ]/i);
  });

  it("5xx: câu chung tiếng Việt, mất mạng: câu mất kết nối", () => {
    expect(msg(new ApiError(500, "ERR_INTERNAL", "internal server error"))).not.toMatch(/internal server error/);
    expect(msg(new NetworkError())).toBe(NETWORK_ERROR_MESSAGE);
  });

  it("không bao giờ in chuỗi tiếng Anh thô", () => {
    expect(msg(new Error("boom"))).not.toMatch(/boom/);
  });
});
