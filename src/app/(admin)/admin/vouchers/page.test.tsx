/**
 * L1 — trang /admin/vouchers: checkbox "Voucher dành riêng" thật sự đi tới POST/PUT /vouchers.
 * Test ĐỎ nếu checkbox bị bỏ, hoặc holders_only không nằm trong body gửi lên.
 */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import AdminVouchersPage from "./page";
import { mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const VOUCHERS = [
  {
    id: "v-hidden", code: "VIPONLY", name: "Thưởng cuộc thi", discount_unit: "MONEY", discount_method: "FIXED",
    discount_amount_money: 50000, is_active: true, holders_only: true, first_order_only: false, used_count: 0, usage_limit: 0, usage_per_user: 1,
  },
  {
    id: "v-public", code: "GIAM10", name: "Giảm 10%", discount_unit: "MONEY", discount_method: "PERCENT",
    discount_percent: 10, max_discount_money: 30000, start_date: "2026-10-01T03:00:00Z", end_date: "2026-12-31T03:00:00Z",
    is_active: true, holders_only: false, first_order_only: true, used_count: 3, usage_limit: 10, usage_per_user: 1,
  },
];

beforeEach(() => {
  resetMockApi();
  mockApi.get.mockImplementation(async (url: string) => {
    if (url === "/vouchers") return { data: { vouchers: VOUCHERS, total_count: 2, limit: 100, offset: 0 } };
    throw new Error(`GET không mong đợi trong test: ${url}`);
  });
  mockApi.post.mockResolvedValue({ data: { id: "new" } });
  mockApi.put.mockResolvedValue({ data: { id: "v-public" } });
});

// "Cách giảm" là Select shadcn (combobox): mở rồi chọn mục "Phần trăm".
function pickPercentMethod() {
  fireEvent.click(screen.getByRole("combobox", { name: /Cách giảm/ }));
  fireEvent.click(screen.getByRole("option", { name: "Phần trăm" }));
}

describe("/admin/vouchers — voucher dành riêng (holders_only)", () => {
  it("liệt kê voucher và đánh dấu 'Dành riêng' đúng dòng", async () => {
    renderWithProviders(<AdminVouchersPage />);
    const rows = await screen.findAllByTestId("admin-voucher-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("VIPONLY");
    expect(rows[0].textContent).toContain("Dành riêng");
    expect(rows[1].textContent).not.toContain("Dành riêng");
  });

  // ADM: danh sách chỉ gắn huy hiệu "Dành riêng", thiếu huy hiệu cho voucher "chỉ đơn đầu tiên"
  // nên admin phải mở từng form mới biết. Test ĐỎ nếu huy hiệu "Đơn đầu tiên" biến mất hoặc gắn sai dòng.
  it("đánh dấu 'Đơn đầu tiên' đúng dòng, không lẫn với 'Dành riêng'", async () => {
    renderWithProviders(<AdminVouchersPage />);
    const rows = await screen.findAllByTestId("admin-voucher-row");
    expect(rows[0].textContent).not.toContain("Đơn đầu tiên");
    expect(rows[1].textContent).toContain("Đơn đầu tiên");
    expect(rows[1].textContent).not.toContain("Dành riêng");
  });

  // L6 mục 7: bật Dành riêng cho voucher đang công khai không thu hồi quyền người đã lưu — ghi rõ ở form.
  it("có ghi chú dưới công tắc: bật cho voucher đã công khai không thu hồi quyền người đã lưu", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    const note = screen.getByTestId("holders-only-enable-note");
    expect(note.textContent).toContain("KHÔNG thu hồi");
    expect(note.textContent).toContain("đã lưu");
  });

  // L6 mục 8: sửa voucher, xoá ô ngày và trần giảm thì PUT gửi null (trước đây ô trống không gửi gì).
  it("sửa voucher: xoá ngày bắt đầu/kết thúc và trần giảm thì PUT gửi null", async () => {
    renderWithProviders(<AdminVouchersPage />);
    const rows = await screen.findAllByTestId("admin-voucher-row");
    fireEvent.click(rows[1].querySelector("button") as HTMLButtonElement);

    const form = screen.getByTestId("voucher-form");
    const [start, end] = Array.from(form.querySelectorAll("input[type=datetime-local]")) as HTMLInputElement[];
    expect(start.value).not.toBe(""); // form điền sẵn ngày hiện có
    expect(end.value).not.toBe("");
    fireEvent.change(start, { target: { value: "" } });
    fireEvent.change(end, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText(/Giảm tối đa/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(mockApi.put).toHaveBeenCalledTimes(1));
    const [url, body] = mockApi.put.mock.calls[0] as [string, Record<string, unknown>];
    expect(url).toBe("/vouchers/v-public");
    expect(body).toMatchObject({ start_date: null, end_date: null, max_discount_money: null });
  });

  it("sửa voucher mà giữ nguyên ngày và trần thì gửi lại giá trị, không gửi null", async () => {
    renderWithProviders(<AdminVouchersPage />);
    const rows = await screen.findAllByTestId("admin-voucher-row");
    fireEvent.click(rows[1].querySelector("button") as HTMLButtonElement);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(mockApi.put).toHaveBeenCalledTimes(1));
    const body = mockApi.put.mock.calls[0][1] as Record<string, unknown>;
    expect(typeof body.start_date).toBe("string");
    expect(typeof body.end_date).toBe("string");
    expect(body.max_discount_money).toBe(30000);
  });

  it("tạo voucher mặc định công khai: body có holders_only=false", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    const checkbox = screen.getByRole("checkbox", { name: /voucher dành riêng/i });
    expect(checkbox.getAttribute("aria-checked")).toBe("false");

    fireEvent.change(screen.getByPlaceholderText("VD: GIAM50K"), { target: { value: "moi123" } });
    const form = screen.getByTestId("voucher-form");
    fireEvent.change(form.querySelectorAll("input")[1], { target: { value: "Voucher mới" } });
    fireEvent.change(screen.getByLabelText(/Số tiền giảm/), { target: { value: "20000" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo voucher" }));

    await waitFor(() => expect(mockApi.post).toHaveBeenCalledTimes(1));
    expect(mockApi.post).toHaveBeenCalledWith("/vouchers", expect.objectContaining({ code: "MOI123", holders_only: false }));
  });

  it("bật checkbox rồi tạo: body có holders_only=true", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    fireEvent.change(screen.getByPlaceholderText("VD: GIAM50K"), { target: { value: "rieng1" } });
    const form = screen.getByTestId("voucher-form");
    fireEvent.change(form.querySelectorAll("input")[1], { target: { value: "Voucher riêng" } });
    fireEvent.change(screen.getByLabelText(/Số tiền giảm/), { target: { value: "20000" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /voucher dành riêng/i }));
    fireEvent.click(screen.getByRole("button", { name: "Tạo voucher" }));

    await waitFor(() => expect(mockApi.post).toHaveBeenCalledTimes(1));
    expect(mockApi.post).toHaveBeenCalledWith("/vouchers", expect.objectContaining({ holders_only: true }));
  });

  it("sửa voucher dành riêng: checkbox điền sẵn, tắt đi thì PUT gửi holders_only=false", async () => {
    renderWithProviders(<AdminVouchersPage />);
    const rows = await screen.findAllByTestId("admin-voucher-row");
    fireEvent.click(rows[0].querySelector("button") as HTMLButtonElement);

    const checkbox = screen.getByRole("checkbox", { name: /voucher dành riêng/i });
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(mockApi.put).toHaveBeenCalledTimes(1));
    expect(mockApi.put).toHaveBeenCalledWith("/vouchers/v-hidden", expect.objectContaining({ holders_only: false }));
  });

  it("công tắc 'Chỉ áp dụng cho đơn hàng đầu tiên': mặc định tắt, bật rồi tạo thì body có first_order_only=true", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    fireEvent.change(screen.getByPlaceholderText("VD: GIAM50K"), { target: { value: "dau1" } });
    const form = screen.getByTestId("voucher-form");
    fireEvent.change(form.querySelectorAll("input")[1], { target: { value: "Đơn đầu" } });
    fireEvent.change(screen.getByLabelText(/Số tiền giảm/), { target: { value: "20000" } });
    const toggle = screen.getByRole("checkbox", { name: "Chỉ áp dụng cho đơn hàng đầu tiên" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "Tạo voucher" }));

    await waitFor(() => expect(mockApi.post).toHaveBeenCalledTimes(1));
    expect(mockApi.post).toHaveBeenCalledWith("/vouchers", expect.objectContaining({ first_order_only: true }));
  });

  it("form sai thì báo lỗi tại form và KHÔNG gọi API", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    fireEvent.click(screen.getByRole("button", { name: "Tạo voucher" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mockApi.post).not.toHaveBeenCalled();
  });

  // ADM-L1 (QA2 261013): max={100} kích hoạt tooltip tiếng Anh của trình duyệt và chặn gửi form trước khi
  // validate tiếng Việt chạy.
  it("giảm 150% thì báo lỗi tiếng Việt tại form (không dùng tooltip native) và KHÔNG gọi API", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    const form = screen.getByTestId("voucher-form") as HTMLFormElement;
    expect(form.noValidate).toBe(true);

    fireEvent.change(screen.getByPlaceholderText("VD: GIAM50K"), { target: { value: "pct150" } });
    fireEvent.change(form.querySelectorAll("input")[1], { target: { value: "Giảm quá tay" } });
    pickPercentMethod();
    fireEvent.change(screen.getByLabelText("Giảm (%)"), { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo voucher" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Phần trăm giảm phải lớn hơn 0 và không quá 100.");
    expect(mockApi.post).not.toHaveBeenCalled();
  });

  // Smoke vòng 2: noValidate đã chặn tooltip, nhưng `input.validationMessage` vẫn là tiếng Anh ("Value must be
  // less than or equal to 100.") chừng nào input còn ràng buộc min/max native — công cụ kiểm thử và trình đọc
  // màn hình đọc được chuỗi đó. Giới hạn 0-100 do voucher-form-model kiểm bằng tiếng Việt, nên input bỏ min/max.
  it("ô Giảm (%) không mang ràng buộc native min/max (thông báo native là tiếng Anh)", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    pickPercentMethod();
    const percent = screen.getByLabelText("Giảm (%)") as HTMLInputElement;
    expect(percent.hasAttribute("max")).toBe(false);
    expect(percent.hasAttribute("min")).toBe(false);
  });

  // L6 mục 8: phân trang thật thay cho giới hạn 100 voucher đầu.
  it("phân trang: hiện Trang 1/3, bấm Sau gọi backend với offset của trang kế", async () => {
    mockApi.get.mockImplementation(async (url: string, config?: { params?: { limit?: number; offset?: number } }) => {
      if (url !== "/vouchers") throw new Error(`GET không mong đợi trong test: ${url}`);
      const offset = config?.params?.offset ?? 0;
      return { data: { vouchers: [{ ...VOUCHERS[1], id: `p${offset}`, code: `PAGE${offset}` }], total_count: 45, limit: 20, offset } };
    });
    renderWithProviders(<AdminVouchersPage />);
    const nav = await screen.findByTestId("voucher-pagination");
    expect(nav.textContent).toContain("Trang 1/3");
    expect(nav.textContent).toContain("45 voucher");
    expect(mockApi.get).toHaveBeenCalledWith("/vouchers", { params: { limit: 20, offset: 0 } });
    expect((screen.getByRole("button", { name: "Trước" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    await waitFor(() => expect(mockApi.get).toHaveBeenCalledWith("/vouchers", { params: { limit: 20, offset: 20 } }));
    await waitFor(() => expect(screen.getByTestId("voucher-pagination").textContent).toContain("Trang 2/3"));
    expect((await screen.findAllByTestId("admin-voucher-row"))[0].textContent).toContain("PAGE20");
  });

  it("chỉ một trang thì không hiện thanh phân trang", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    expect(screen.queryByTestId("voucher-pagination")).toBeNull();
  });
});

describe("/admin/vouchers — QA3-11", () => {
  it("danh sách hiện ngày hiệu lực theo giờ VN, hoặc 'không giới hạn' khi không đặt ngày", async () => {
    renderWithProviders(<AdminVouchersPage />);
    const rows = await screen.findAllByTestId("admin-voucher-row");
    expect(rows[0].querySelector("[data-testid=voucher-validity]")?.textContent).toBe("Hiệu lực: không giới hạn thời gian");
    expect(rows[1].querySelector("[data-testid=voucher-validity]")?.textContent).toBe(
      "Hiệu lực: 01/10/2026 10:00 – 31/12/2026 10:00",
    );
  });

  it("tạo với mã có khoảng trắng/ký tự đặc biệt: báo lỗi tiếng Việt, KHÔNG gọi POST", async () => {
    renderWithProviders(<AdminVouchersPage />);
    await screen.findAllByTestId("admin-voucher-row");
    fireEvent.change(screen.getByPlaceholderText("VD: GIAM50K"), { target: { value: "qa3 test!" } });
    const form = screen.getByTestId("voucher-form");
    fireEvent.change(form.querySelectorAll("input")[1], { target: { value: "Voucher thử" } });
    fireEvent.change(screen.getByLabelText(/Số tiền giảm/), { target: { value: "20000" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo voucher" }));

    expect((await screen.findByText(/chỉ gồm chữ cái không dấu, số/)).textContent).toContain("gạch dưới");
    expect(mockApi.post).not.toHaveBeenCalled();
    // Ô mã tự viết hoa khi gõ.
    expect((screen.getByPlaceholderText("VD: GIAM50K") as HTMLInputElement).value).toBe("QA3 TEST!");
  });
});
