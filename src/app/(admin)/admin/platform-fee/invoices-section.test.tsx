/** Hoá đơn phí sàn (admin): cột "Đối tác" nêu tên giảng viên / trung tâm, không chỉ loại đối tác. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const base = {
  subscription_id: "s1", owner_id: "o1", tier_id: "t1", tier_name: "Gói tháng", period: "MONTHLY", months: 1,
  amount: "500000", currency: "VND", status: "PENDING", created_at: "2026-12-01T00:00:00Z",
};
vi.mock("@/hooks/queries/use-platform-fee", () => ({
  useAdminPlatformFeeInvoices: () => ({
    isLoading: false, isError: false, isPlaceholderData: false, error: null, refetch: vi.fn(),
    data: {
      total: 2, page: 1, page_size: 20,
      items: [
        { ...base, id: "i1", owner_type: "TEACHER", owner_name: "Nguyễn Văn A", payment_code: "PFA" },
        { ...base, id: "i2", owner_type: "ORG", payment_code: "PFB" },
      ],
    },
  }),
  useAdminVerifyPlatformFeeInvoice: () => ({ mutate: vi.fn(), isPending: false, variables: undefined }),
}));

import { InvoicesSection } from "./invoices-section";

describe("InvoicesSection", () => {
  it("hiện tên đối tác kèm loại; thiếu tên thì chỉ hiện loại", () => {
    render(<InvoicesSection />);
    expect(screen.getByText("Nguyễn Văn A")).toBeTruthy();
    const rows = screen.getAllByRole("row");
    expect(rows[1].textContent).toContain("Nguyễn Văn A");
    expect(rows[2].textContent).not.toContain("Nguyễn Văn A");
  });
});
