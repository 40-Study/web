/** Học sinh phải biết TRƯỚC khi xác nhận rằng cả ba quyền xem bật sẵn (kể cả khi liên kết lại) và tắt được sau đó. */
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import { IncomingLinkRequestsCard } from "./incoming-link-requests-card";

beforeEach(() => resetMockApi());

describe("IncomingLinkRequestsCard", () => {
  it("nói rõ cả ba quyền xem bật sẵn khi liên kết và có thể tắt sau", async () => {
    mockApi.get.mockResolvedValue(envelope([
      {
        id: "r-1", status: "pending", relationship: "parent", student_email: "con@demo.com", created_at: "2026-12-01T09:00:00+07:00",
        parent: { id: "p-1", username: "me", full_name: "Mẹ Lan", email: "me@demo.com" },
      },
    ]));
    renderWithProviders(<IncomingLinkRequestsCard />);

    expect(await screen.findByRole("button", { name: "Xác nhận" })).toBeTruthy();
    const note = screen.getByTestId("link-permissions-default-note").textContent ?? "";
    expect(note).toContain("Cả ba quyền xem đều được bật sẵn khi liên kết");
    expect(note).toContain("kể cả khi trước đây bạn từng tắt quyền của người này");
    expect(note).toContain("bạn có thể tắt từng quyền");
  });

  it("hiện ngày sinh phụ huynh khai và nói rõ luật dưới 18 tuổi", async () => {
    mockApi.get.mockResolvedValue(envelope([
      {
        id: "r-2", status: "pending", relationship: "parent", student_email: "con@demo.com", created_at: "2026-12-01T09:00:00+07:00",
        student_date_of_birth: "2011-05-20",
        parent: { id: "p-1", username: "me", full_name: "Mẹ Lan", email: "me@demo.com" },
      },
    ]));
    renderWithProviders(<IncomingLinkRequestsCard />);

    const dob = await screen.findByTestId("link-request-dob");
    expect(dob.textContent).toContain("20/05/2011");
    expect(screen.getByTestId("link-permissions-default-note").textContent).toContain("Nếu bạn dưới 18 tuổi");
  });

  it("yêu cầu cũ không có ngày sinh thì không hiện dòng ngày sinh", async () => {
    mockApi.get.mockResolvedValue(envelope([
      {
        id: "r-3", status: "pending", relationship: "parent", student_email: "con@demo.com", created_at: "2026-12-01T09:00:00+07:00",
        parent: { id: "p-1", username: "me", full_name: "Mẹ Lan", email: "me@demo.com" },
      },
    ]));
    renderWithProviders(<IncomingLinkRequestsCard />);

    await screen.findByRole("button", { name: "Xác nhận" });
    expect(screen.queryByTestId("link-request-dob")).toBeNull();
  });
});
