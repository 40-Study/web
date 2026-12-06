import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuthPendingCard } from "./auth-pending-card";

describe("AuthPendingCard", () => {
  it("báo trạng thái đang xử lý bằng chữ thay vì màn trơn", () => {
    render(<AuthPendingCard text="Đang chuyển hướng…" />);
    expect(screen.getByRole("status").textContent).toContain("Đang chuyển hướng…");
  });

  it("mặc định ghi Đang tải", () => {
    render(<AuthPendingCard />);
    expect(screen.getByRole("status").textContent).toContain("Đang tải...");
  });
});
