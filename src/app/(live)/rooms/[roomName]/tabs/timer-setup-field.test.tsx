import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { clampTimerUnit, sanitizeTimerDigits, TimerPresets, TimerSetupField } from "./timer-setup-field";

describe("timer helpers", () => {
  it("lọc ký tự không phải số và giữ tối đa 2 chữ số", () => {
    expect(sanitizeTimerDigits("1a2b3")).toBe("12");
    expect(sanitizeTimerDigits("")).toBe("");
  });
  it("kẹp 0-59, rỗng là 0", () => {
    expect(clampTimerUnit("75")).toBe(59);
    expect(clampTimerUnit("")).toBe(0);
    expect(clampTimerUnit("07")).toBe(7);
  });
});

function Harness({ onEnter = () => {} }: { onEnter?: () => void }) {
  const [v, setV] = useState(5);
  return <><TimerSetupField value={v} label="Phút" onChange={setV} onEnter={onEnter} /><output data-testid="v">{v}</output></>;
}

describe("TimerSetupField", () => {
  it("gõ 25 đặt đúng 25 phút", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Phút") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "25" } });
    expect(screen.getByTestId("v").textContent).toBe("25");
    expect(input.value).toBe("25");
  });
  it("gõ 75 bị kẹp về 59; chữ bị bỏ", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Phút") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "75" } });
    expect(input.value).toBe("59");
    fireEvent.change(input, { target: { value: "x" } });
    expect(input.value).toBe("");
    expect(screen.getByTestId("v").textContent).toBe("0");
  });
  it("blur đưa về dạng 2 chữ số", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Phút") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.blur(input);
    expect(input.value).toBe("07");
  });
  it("focus chọn hết nội dung", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Phút") as HTMLInputElement;
    const select = vi.spyOn(input, "select");
    fireEvent.focus(input);
    expect(select).toHaveBeenCalled();
  });
  it("Enter gọi onEnter", () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    fireEvent.keyDown(screen.getByLabelText("Phút"), { key: "Enter" });
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});

describe("TimerPresets", () => {
  it("có mốc 1/3/5/10 phút", () => {
    const onPick = vi.fn();
    render(<TimerPresets onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "10 phút" }));
    expect(onPick).toHaveBeenCalledWith(10);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["1 phút", "3 phút", "5 phút", "10 phút"]);
  });
});
