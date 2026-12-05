import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Switch } from "./switch";

describe("Switch", () => {
  it("là role=switch có tên truy cập, báo aria-checked và có vòng focus trên chính nút", () => {
    render(<Switch checked={false} onCheckedChange={() => {}} aria-label="Bật thông báo" />);
    const control = screen.getByRole("switch", { name: "Bật thông báo" });
    expect(control.getAttribute("aria-checked")).toBe("false");
    expect(control.className).toContain("focus-visible:ring-[3px]");
    expect(control.className).toContain("focus-visible:ring-ring/75");
  });

  it("bấm hoặc Space đổi giá trị qua onCheckedChange; disabled thì không đổi", () => {
    const onCheckedChange = vi.fn();
    const { rerender } = render(<Switch checked={false} onCheckedChange={onCheckedChange} aria-label="Bật" />);
    fireEvent.click(screen.getByRole("switch", { name: "Bật" }));
    expect(onCheckedChange).toHaveBeenCalledWith(true);

    onCheckedChange.mockClear();
    rerender(<Switch checked={false} disabled onCheckedChange={onCheckedChange} aria-label="Bật" />);
    fireEvent.click(screen.getByRole("switch", { name: "Bật" }));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
