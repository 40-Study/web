import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Switch } from "./switch";

describe("Switch", () => {
  it("input thật bị ẩn (sr-only) nên vòng focus nằm trên nhãn bao ngoài", () => {
    render(<Switch checked={false} onCheckedChange={() => {}} aria-label="Bật thông báo" />);
    const input = screen.getByLabelText("Bật thông báo");
    expect(input.className).toContain("sr-only");
    const wrapper = input.closest("label");
    expect(wrapper?.className).toContain("focus-within:ring-2");
    expect(wrapper?.className).toContain("focus-within:ring-primary-500");
  });
});
