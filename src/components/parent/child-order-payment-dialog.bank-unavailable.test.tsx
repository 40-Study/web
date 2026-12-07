/**
 * Đơn mới tạo mà ngân hàng chưa tra cứu được (payment_state "unknown", bank_unavailable): hộp phải vẫn hiện thông tin
 * chuyển khoản/QR để phụ huynh trả đơn, chỉ kèm cảnh báo đối chiếu chậm. Chỉ khi mã đã hết hạn và hết ân hạn mới sang
 * màn "đang đối chiếu".
 */
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("@/services/parent-tuition.service", () => ({
  parentTuitionService: { getPaymentStatus: vi.fn(), checkPayment: vi.fn() },
}));

import { parentTuitionService } from "@/services/parent-tuition.service";
import { BANK_UNAVAILABLE_NOTICE } from "@/hooks/queries/use-orders";
import { ChildOrderPaymentDialog } from "./child-order-payment-dialog";

function intent(expiredAt: string) {
  return {
    order_id: "o1",
    payment_code: "PAY1",
    amount: 499000,
    currency: "VND",
    expired_at: expiredAt,
    bank_transfer_info: { bank_name: "MB Bank", account_number: "0123456789", account_name: "FORTEX", content: "40STUDY PAY1" },
  };
}

function renderDialog(expiredAt: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ChildOrderPaymentDialog childId="c1" orderId="o1" intent={intent(expiredAt)} open onOpenChange={vi.fn()} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.mocked(parentTuitionService.getPaymentStatus).mockReset();
  vi.mocked(parentTuitionService.getPaymentStatus).mockResolvedValue({
    order_id: "o1", status: "processing", amount: 499000, reconciling: true, bank_unavailable: true, payment_state: "unknown",
  });
});

describe("ChildOrderPaymentDialog — ngân hàng chưa tra cứu được", () => {
  it("mã còn hạn: vẫn hiện thông tin chuyển khoản và cảnh báo chậm, không sang màn đối chiếu", async () => {
    renderDialog(new Date(Date.now() + 10 * 60_000).toISOString());
    await waitFor(() => expect(parentTuitionService.getPaymentStatus).toHaveBeenCalled());

    expect(await screen.findByText("0123456789")).toBeTruthy();
    expect(screen.getByText("40STUDY PAY1")).toBeTruthy();
    expect(await screen.findByText(BANK_UNAVAILABLE_NOTICE)).toBeTruthy();
    expect(screen.queryByText("Đang đối chiếu thanh toán")).toBeNull();
  });

  it("mã đã hết hạn quá ân hạn: sang màn đang đối chiếu", async () => {
    renderDialog(new Date(Date.now() - 2 * 60 * 60_000).toISOString());

    expect(await screen.findByText("Đang đối chiếu thanh toán")).toBeTruthy();
  });
});
