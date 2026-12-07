/**
 * Học phí phụ huynh (backend #164): envelope `{message, data}`, header Idempotency-Key bắt buộc ở payment-intent, mã lỗi
 * giữ nguyên để web nói đúng lý do, biên lai PDF (409 ERR_RECEIPT_NOT_AVAILABLE trả JSON trong body Blob).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ request: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));

import {
  isChildPaymentPermissionDenied,
  parentTuitionErrorMessage,
  parentTuitionService,
  receiptFilename,
} from "./parent-tuition.service";
import { BusinessApiError } from "./business-request";

const ok = (data: unknown) => ({ status: 200, data: { message: "success", data }, headers: {} });

beforeEach(() => {
  api.request.mockReset();
});

describe("parentTuitionService", () => {
  it("payment-intent gửi header Idempotency-Key + bank_transfer, trả data trong envelope", async () => {
    api.request.mockResolvedValue(ok({ order_id: "o1", payment_code: "PAY1", amount: 500000, expired_at: "2026-11-30T03:00:00Z" }));
    const intent = await parentTuitionService.createPaymentIntent("c1", "o1", "key-123");
    expect(intent.payment_code).toBe("PAY1");
    const config = api.request.mock.calls[0][0];
    expect(config).toMatchObject({
      method: "POST",
      url: "/parent/children/c1/orders/o1/payment-intent",
      headers: { "Idempotency-Key": "key-123" },
      data: { payment_method: "bank_transfer" },
    });
  });

  it("danh sách: status rỗng không gửi tham số status", async () => {
    api.request.mockResolvedValue(ok({ orders: [], total_count: 0, page: 1, limit: 10, total_pages: 0 }));
    await parentTuitionService.listChildOrders("c1", { status: "", page: 2, limit: 10 });
    expect(api.request.mock.calls[0][0].params).toEqual({ page: 2, limit: 10 });
    await parentTuitionService.listChildOrders("c1", { status: "completed", page: 1, limit: 10 });
    expect(api.request.mock.calls[1][0].params).toEqual({ status: "completed", page: 1, limit: 10 });
  });

  it("403 ERR_CHILD_PERMISSION_DENIED giữ code -> nhận diện được + câu tiếng Việt", async () => {
    api.request.mockResolvedValue({ status: 403, data: { code: "ERR_CHILD_PERMISSION_DENIED", message: "x" }, headers: {} });
    const err = await parentTuitionService.listChildOrders("c1").catch((e) => e);
    expect(isChildPaymentPermissionDenied(err)).toBe(true);
    expect(parentTuitionErrorMessage(err, "fallback")).toMatch(/chưa cho phép bạn thanh toán hộ/);
  });

  it("mã lỗi thanh toán có câu tiếng Việt riêng; mã lạ dùng câu dự phòng", () => {
    const e = (code: string, status = 409) => new BusinessApiError(status, code, "english");
    expect(parentTuitionErrorMessage(e("ERR_ORDER_NOT_PAYABLE"), "fb")).toMatch(/không còn thanh toán được/);
    expect(parentTuitionErrorMessage(e("ERR_ORDER_EXPIRED"), "fb")).toMatch(/hết hạn/);
    expect(parentTuitionErrorMessage(e("IDEMPOTENCY_IN_PROGRESS"), "fb")).toMatch(/đang được xử lý/);
    expect(parentTuitionErrorMessage(e("SOMETHING_NEW"), "fb")).toBe("fb");
  });

  it("ERR_ALREADY_ENROLLED: dùng câu của backend vì có tên khoá", () => {
    const err = new BusinessApiError(409, "ERR_ALREADY_ENROLLED", 'Con đã học khoá học "Khoá Docker" rồi.');
    expect(parentTuitionErrorMessage(err, "fb")).toBe('Con đã học khoá học "Khoá Docker" rồi.');
  });

  it("biên lai: trả Blob + tên file từ Content-Disposition", async () => {
    const blob = new Blob(["%PDF"], { type: "application/pdf" });
    api.request.mockResolvedValue({
      status: 200,
      data: blob,
      headers: { "content-disposition": 'attachment; filename="bien-lai-ORD-9.pdf"' },
    });
    const file = await parentTuitionService.downloadReceipt("c1", "o1", "fallback.pdf");
    expect(file.filename).toBe("bien-lai-ORD-9.pdf");
    expect(file.blob).toBe(blob);
    expect(api.request.mock.calls[0][0]).toMatchObject({ url: "/parent/children/c1/orders/o1/receipt", responseType: "blob" });
  });

  it("biên lai 409: đọc JSON trong body Blob, ném lỗi giữ code ERR_RECEIPT_NOT_AVAILABLE", async () => {
    const body = new Blob([JSON.stringify({ code: "ERR_RECEIPT_NOT_AVAILABLE", message: "Đơn chưa hoàn tất" })]);
    api.request.mockResolvedValue({ status: 409, data: body, headers: {} });
    const err = await parentTuitionService.downloadReceipt("c1", "o1", "x.pdf").catch((e) => e);
    expect(err).toBeInstanceOf(BusinessApiError);
    expect(err.code).toBe("ERR_RECEIPT_NOT_AVAILABLE");
    expect(parentTuitionErrorMessage(err, "fb")).toBe("Biên lai chỉ có khi đơn đã thanh toán hoàn tất.");
  });

  it("receiptFilename: thiếu header dùng tên dự phòng", () => {
    expect(receiptFilename(undefined, "a.pdf")).toBe("a.pdf");
    expect(receiptFilename("attachment; filename=b.pdf", "a.pdf")).toBe("b.pdf");
  });
});
