/**
 * Mã VietQR trong dialog chuyển khoản: chỉ hiện khi dựng được chuỗi an toàn, và không thay thế
 * thông tin chữ (học viên vẫn sao chép được nếu app không quét được QR).
 */
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BankTransferDialog } from "./bank-transfer-dialog";

function renderDialog(props: Partial<React.ComponentProps<typeof BankTransferDialog>> = {}) {
  render(
    <BankTransferDialog
      open
      onOpenChange={vi.fn()}
      amount={499000}
      bankName="MBBank"
      accountNumber="0123456789"
      paymentContent="40STUDY PAY261130102030a1b2c3d4"
      qrPaymentCode="PAY261130102030a1b2c3d4"
      status="pending"
      {...props}
    />
  );
}

describe("BankTransferDialog — mã VietQR", () => {
  it("đủ thông tin MB Bank: vẽ QR mang mã thanh toán, vẫn giữ nội dung chữ", async () => {
    renderDialog();
    const qr = await screen.findByTestId("bank-transfer-qr");
    expect(qr.getAttribute("data-payload")).toContain("PAY261130102030a1b2c3d4");
    expect(qr.querySelector("svg")).toBeTruthy();
    expect(screen.getByText("40STUDY PAY261130102030a1b2c3d4")).toBeTruthy();
  });

  it("không truyền qrPaymentCode: không có QR", async () => {
    renderDialog({ qrPaymentCode: undefined });
    await waitFor(() => expect(screen.getByText("Số tiền cần chuyển")).toBeTruthy());
    expect(screen.queryByTestId("bank-transfer-qr")).toBeNull();
  });

  it("ngân hàng ngoài bảng BIN: không có QR", async () => {
    renderDialog({ bankName: "Vietcombank" });
    await waitFor(() => expect(screen.getByText("Số tiền cần chuyển")).toBeTruthy());
    expect(screen.queryByTestId("bank-transfer-qr")).toBeNull();
  });

  it("chưa cấu hình tài khoản nhận tiền: không có QR", async () => {
    renderDialog({ accountNumber: undefined });
    await waitFor(() => expect(screen.getByText(/Chưa cấu hình đầy đủ/)).toBeTruthy());
    expect(screen.queryByTestId("bank-transfer-qr")).toBeNull();
  });
});
