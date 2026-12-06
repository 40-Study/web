import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RefetchIndicator } from "./refetch-indicator";

describe("RefetchIndicator", () => {
  it("hiện khi đang tải dữ liệu mới", () => {
    render(<RefetchIndicator active />);
    expect(screen.getByRole("status").textContent).toContain("Đang cập nhật");
  });

  it("không vẽ gì khi không hoạt động", () => {
    const { container } = render(<RefetchIndicator active={false} />);
    expect(container.innerHTML).toBe("");
  });
});
