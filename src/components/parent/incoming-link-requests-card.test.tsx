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
});
