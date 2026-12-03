import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Slider } from "./slider";

describe("Slider — tên truy cập của thumb", () => {
  it("một aria-label được áp cho thumb", () => {
    render(<Slider aria-label="Cỡ chữ" value={[50]} onValueChange={() => {}} />);
    expect(screen.getByRole("slider", { name: "Cỡ chữ" })).toBeTruthy();
  });

  it("mảng aria-label đặt tên riêng cho từng thumb của slider khoảng", () => {
    render(<Slider aria-label={["Giá tối thiểu", "Giá tối đa"]} value={[10, 90]} onValueChange={() => {}} />);
    expect(screen.getByRole("slider", { name: "Giá tối thiểu" })).toBeTruthy();
    expect(screen.getByRole("slider", { name: "Giá tối đa" })).toBeTruthy();
  });
});
