/**
 * "Mua cho con" (POST /parent/children/:id/orders): chọn con, khoá theo lớp bắt buộc chọn lớp, Idempotency-Key giữ qua
 * lỗi tạm và đổi sau lỗi nghiệp vụ, lỗi mới (đã học, trùng lịch, liên kết huỷ, không có quyền, lớp đầy) báo tiếng Việt,
 * tạo đơn xong mở ngay phiên chuyển khoản; đơn 0đ ghi danh con luôn.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ request: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

import { ParentBuyForChildDialog } from "./parent-buy-for-child-dialog";
import { NetworkError } from "@/lib/errors";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";

const FUTURE = "2099-01-01T00:00:00Z";
const ok = (data: unknown) => ({ status: 200, data: { message: "success", data }, headers: {} });
const fail = (status: number, code: string, message = "x") => ({ status, data: { code, message }, headers: {} });
const created = (over: Record<string, unknown> = {}) => ({
  id: "o9", order_number: "ORD-9", subtotal: 400000, discount_amount: 0, tax_amount: 0, total_amount: 400000, currency: "VND",
  status: "pending", payment_state: "pending", purchased_by_parent: true, items: [], created_at: "2026-12-03T01:00:00Z", ...over,
});
const intent = { order_id: "o9", payment_code: "PAY9", amount: 400000, currency: "VND", expired_at: FUTURE,
  bank_transfer_info: { bank_name: "MB", account_number: "123", account_name: "FORTEX", content: "40STUDY PAY9" } };
const openClass = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id, name, max_students: 20, student_count: 2, seats_left: 18, is_full: false, teachers: [], schedules: [],
  next_session: null, is_member: false, ...over,
});

const cohort = { id: "k1", title: "Python theo lớp", price: 400000, deliveryMode: "cohort" as const };
const selfPaced = { id: "k2", title: "Toán 9", price: 400000, deliveryMode: "self_paced" as const };

type Config = { method: string; url: string; headers?: Record<string, string>; data?: Record<string, unknown> };
let orderReply: (config: Config, n: number) => unknown;
const orderCalls = () => api.request.mock.calls.map(([c]) => c as Config).filter((c) => c.method === "POST" && /\/orders$/.test(c.url));

beforeEach(() => {
  api.request.mockReset();
  api.get.mockReset();
  toastSuccess.mockReset();
  useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true, hasHydrated: true, activeRole: "PARENT", roles: [] });
  api.get.mockImplementation(async (url: string) => {
    if (url === "/me/children") {
      return { data: { message: "ok", data: { children: [
        { id: "c1", username: "an", full_name: "Nguyễn An", relationship: "parent" },
        { id: "c2", username: "binh", full_name: "Nguyễn Bình", relationship: "parent" },
      ] } } };
    }
    if (url.endsWith("/open-classes")) {
      return { data: { data: [openClass("cl1", "Lớp tối thứ 3"), openClass("cl2", "Lớp đầy", { is_full: true, seats_left: 0 })] } };
    }
    throw new Error(`unexpected GET ${url}`);
  });
  let n = 0;
  orderReply = () => ok(created());
  api.request.mockImplementation(async (c: Config) => {
    if (c.method === "POST" && /\/orders$/.test(c.url)) return orderReply(c, ++n);
    if (c.url.endsWith("/payment-intent")) return ok(intent);
    if (c.url.endsWith("/payment-status")) return ok({ order_id: "o9", status: "processing", amount: 400000, payment_state: "pending" });
    throw new Error(`unexpected ${c.method} ${c.url}`);
  });
});
afterEach(() => useAuthStore.getState().clearServerSession());

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Tạo đơn và thanh toán" }));

describe("ParentBuyForChildDialog", () => {
  it("trang khoá học: chọn con + chọn lớp, gửi đúng body và key, rồi mở thông tin chuyển khoản", async () => {
    renderWithProviders(<ParentBuyForChildDialog open onOpenChange={vi.fn()} course={cohort} />);
    const button = screen.getByRole("button", { name: "Tạo đơn và thanh toán" });
    await userEvent.click(await screen.findByLabelText("Mua cho"));
    await userEvent.click(screen.getByRole("option", { name: "Nguyễn Bình" }));
    expect(button).toHaveProperty("disabled", true); // chưa chọn lớp
    expect(screen.queryByText("Lớp đầy")).toBeNull(); // lớp hết chỗ không chọn được
    fireEvent.click(await screen.findByRole("radio", { name: /Lớp tối thứ 3/ }));
    fireEvent.change(screen.getByLabelText(/Mã giảm giá/), { target: { value: " CON10 " } });
    submit();

    expect(await screen.findByText("40STUDY PAY9")).toBeTruthy();
    const [call] = orderCalls();
    expect(call.url).toBe("/parent/children/c2/orders");
    expect(call.headers?.["Idempotency-Key"]).toBeTruthy();
    expect(call.data).toEqual({ course_ids: ["k1"], class_selections: [{ course_id: "k1", class_id: "cl1" }], coupon_code: "CON10" });
    const intentCall = api.request.mock.calls.map(([c]) => c as Config).find((c) => c.url.endsWith("/payment-intent"));
    expect(intentCall?.url).toBe("/parent/children/c2/orders/o9/payment-intent");
  });

  it("lỗi mạng: bấm lại dùng CÙNG key; lỗi nghiệp vụ: lần sau key MỚI", async () => {
    orderReply = (_c, n) => {
      if (n === 1) throw new NetworkError();
      if (n === 2) return fail(409, "ERR_ALREADY_ENROLLED", "Con đã học khoá học này rồi.");
      return ok(created());
    };
    renderWithProviders(<ParentBuyForChildDialog open onOpenChange={vi.fn()} course={selfPaced} childId="c1" />);
    submit();
    expect(await screen.findByRole("alert")).toBeTruthy();
    submit();
    expect(await screen.findByText("Con đã học khoá học này rồi.")).toBeTruthy();
    submit();
    await waitFor(() => expect(orderCalls()).toHaveLength(3));
    const keys = orderCalls().map((c) => c.headers?.["Idempotency-Key"]);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
    expect(screen.queryByLabelText("Mua cho")).toBeNull(); // con cố định: không chọn con
  });

  it.each([
    ["ERR_CHILD_NOT_LINKED", 403, /chưa liên kết/],
    ["ERR_CHILD_PERMISSION_DENIED", 403, /Con chưa cho phép bạn thanh toán hộ/],
    ["CLASS_FULL", 409, /vừa hết chỗ/],
    ["ERR_VOUCHER_USAGE_LIMIT", 400, /hết lượt dùng của con/],
  ])("%s báo tiếng Việt", async (code, status, text) => {
    orderReply = () => fail(status, code);
    renderWithProviders(<ParentBuyForChildDialog open onOpenChange={vi.fn()} course={selfPaced} childId="c1" />);
    submit();
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it("trùng lịch: hiện câu của backend (nêu lớp trùng) và bỏ chọn lớp", async () => {
    orderReply = () => fail(409, "ERR_SCHEDULE_CONFLICT", "Lớp này trùng giờ với lớp Lớp A con đang học (Thứ 2 19:00–21:00). Hãy chọn lớp khác.");
    renderWithProviders(<ParentBuyForChildDialog open onOpenChange={vi.fn()} course={cohort} childId="c1" />);
    fireEvent.click(await screen.findByRole("radio", { name: /Lớp tối thứ 3/ }));
    submit();
    expect(await screen.findByText(/trùng giờ với lớp Lớp A/)).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Lớp tối thứ 3/ }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("button", { name: "Tạo đơn và thanh toán" })).toHaveProperty("disabled", true);
  });

  it("khoá miễn phí: đơn hoàn tất ngay, báo đã ghi danh, không mở chuyển khoản", async () => {
    orderReply = () => ok(created({ total_amount: 0, status: "completed", payment_state: "success" }));
    const onOpenChange = vi.fn();
    renderWithProviders(
      <ParentBuyForChildDialog open onOpenChange={onOpenChange} course={{ ...selfPaced, price: 0 }} childId="c1" />
    );
    fireEvent.click(screen.getByRole("button", { name: "Đăng ký cho con" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã mua khoá học cho con. Con đã được ghi danh."));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(api.request.mock.calls.some(([c]) => (c as Config).url.endsWith("/payment-intent"))).toBe(false);
  });
});
