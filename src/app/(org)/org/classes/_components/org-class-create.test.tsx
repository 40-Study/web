/**
 * GD1 W1c: nút "Tạo lớp" ở /org/classes — chỉ hiện với ORG_CLASSES_MANAGE, tổ chức quá hạn phí sàn thì khoá kèm lời giải
 * thích, tạo lớp gửi POST /classes kèm organization_id của tổ chức đang chọn rồi làm mới danh sách và mở trang lớp, lỗi
 * 403/400/PLATFORM_FEE_EXPIRED báo bằng câu tiếng Việt.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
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
  perms: [] as string[],
  ownerType: "ORG" as "ORG" | "TEACHER" | null,
  locked: false,
}));
vi.mock("@/hooks/queries/use-org-permissions", () => ({
  useOrgPermissions: () => ({
    status: "ready",
    permissions: state.perms,
    hasAny: (list: readonly string[]) => list.some((p) => state.perms.includes(p)),
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/queries/use-platform-fee", () => ({
  usePlatformFeeScope: () => ({ ownerType: state.ownerType }),
  useMyPlatformFee: () => ({ data: { subscription: { locked: state.locked } } }),
}));
vi.mock("@/hooks/queries/use-org-area", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/queries/use-org-area")>()),
  useActiveOrgId: () => "org-1",
}));

import { OrgClassCreateAction } from "./org-class-create";
import { describeOrgClassCreateError } from "../_lib/org-class-create";
import { orgAreaKeys } from "@/hooks/queries/use-org-area";
import { classKeys } from "@/hooks/queries/use-classes";
import { BusinessApiError } from "@/services/business-request";
import { renderWithProviders } from "@/test/utils";

type Reply = { status: number; data: unknown };
let reply: Reply;

beforeEach(() => {
  state.perms = ["ORG_CLASSES_VIEW", "ORG_CLASSES_MANAGE"];
  state.ownerType = "ORG";
  state.locked = false;
  nav.push.mockReset();
  toast.success.mockReset();
  api.request.mockReset();
  reply = { status: 201, data: { message: "ok", data: { id: "class-9", name: "Lớp A" } } };
  api.request.mockImplementation(async () => ({ ...reply, headers: {} }));
});

const openDialog = () => fireEvent.click(screen.getByRole("button", { name: "Tạo lớp" }));
const submit = () => fireEvent.click(screen.getAllByRole("button", { name: "Tạo lớp" }).at(-1)!);

describe("cổng nút Tạo lớp", () => {
  it("có ORG_CLASSES_MANAGE: hiện nút", () => {
    renderWithProviders(<OrgClassCreateAction />);
    expect((screen.getByRole("button", { name: "Tạo lớp" }) as HTMLButtonElement).disabled).toBe(false);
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
    expect((button as HTMLButtonElement).disabled).toBe(true);
    const hint = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toMatch(/quá hạn phí sàn/);
  });

  it("phí sàn của giảng viên (không phải tổ chức) không khoá nút này", () => {
    state.ownerType = "TEACHER";
    state.locked = true;
    renderWithProviders(<OrgClassCreateAction />);
    expect((screen.getByRole("button", { name: "Tạo lớp" }) as HTMLButtonElement).disabled).toBe(false);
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
        data: { name: "Lớp A", description: undefined, max_students: 30, organization_id: "org-1" },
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

  it("403 PLATFORM_FEE_EXPIRED: câu phí sàn, không chuyển trang", async () => {
    reply = { status: 403, data: { code: "PLATFORM_FEE_EXPIRED", message: "platform fee expired" } };
    renderWithProviders(<OrgClassCreateAction />);
    openDialog();
    fireEvent.change(screen.getByLabelText("Tên lớp"), { target: { value: "Lớp A" } });
    submit();
    expect((await screen.findByRole("alert")).textContent).toMatch(/quá hạn phí sàn/);
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("describeOrgClassCreateError", () => {
  const err = (status: number, code: string, message = "x") => new BusinessApiError(status, code, message, undefined, undefined, { message });

  it("403 thiếu quyền tổ chức", () => {
    expect(describeOrgClassCreateError(err(403, "UNKNOWN", "forbidden: not an active member of this organization"))).toBe(
      "Bạn không có quyền tạo lớp trong tổ chức này. Hãy kiểm tra bạn đang chọn đúng tổ chức."
    );
  });

  it("403 chưa có hồ sơ giảng viên (ErrNotTeacher) có câu riêng", () => {
    expect(describeOrgClassCreateError(err(403, "UNKNOWN", "forbidden: only teachers can create classes"))).toMatch(
      /chưa có hồ sơ giảng viên/
    );
  });

  it("400 dữ liệu không hợp lệ", () => {
    expect(describeOrgClassCreateError(err(400, "UNKNOWN", "Failed to create class"))).toMatch(/Thông tin lớp chưa hợp lệ/);
  });

  it("PLATFORM_FEE_EXPIRED", () => {
    expect(describeOrgClassCreateError(err(403, "PLATFORM_FEE_EXPIRED"))).toMatch(/quá hạn phí sàn/);
  });

  it("không bao giờ in chuỗi tiếng Anh thô", () => {
    expect(describeOrgClassCreateError(new Error("boom"))).not.toMatch(/boom/);
  });
});
