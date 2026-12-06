/**
 * Lần tải đầu của /certificates: hiện khung chờ có hình danh sách thẻ, KHÔNG hiện "Bạn chưa có chứng chỉ nào"
 * trước khi dữ liệu về. Trạng thái rỗng chỉ xuất hiện sau khi query thành công với danh sách rỗng.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let query: { data: unknown; isLoading: boolean; isError: boolean };

vi.mock("@/hooks/queries/use-certificates", () => ({
  useMyCertificates: () => ({ ...query, error: null, refetch: vi.fn() }),
}));
vi.mock("@/hooks/use-role-aware-href", () => ({ useRoleAwareHref: () => (href: string) => href }));
vi.mock("@/components/certificate/certificate-card", () => ({
  CertificateCard: ({ certificate }: { certificate: { id: string } }) => <div>cert-{certificate.id}</div>,
}));

import MyCertificatesPage from "./page";

describe("/certificates — trạng thái tải", () => {
  it("đang tải lần đầu: khung chờ, không có trạng thái rỗng", () => {
    query = { data: undefined, isLoading: true, isError: false };
    render(<MyCertificatesPage />);
    expect(screen.getByRole("status").textContent).toContain("Đang tải chứng chỉ");
    expect(screen.queryByText(/Bạn chưa có chứng chỉ nào/)).toBeNull();
    // Tiêu đề trang thật vẫn hiện trong lúc chờ.
    expect(screen.getByRole("heading", { name: "Chứng chỉ của tôi" })).toBeTruthy();
  });

  it("tải xong và rỗng: mới hiện trạng thái rỗng, hết khung chờ", () => {
    query = { data: { data: [], total: 0 }, isLoading: false, isError: false };
    render(<MyCertificatesPage />);
    expect(screen.getByText(/Bạn chưa có chứng chỉ nào/)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
