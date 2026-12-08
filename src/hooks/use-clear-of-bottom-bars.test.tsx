import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { measureBottomBarsClearance, useClearOfBottomBars } from "./use-clear-of-bottom-bars";
import { useRef } from "react";

function rect(top: number, width: number, height: number): DOMRect {
  return { top, bottom: top + height, left: 0, right: width, width, height, x: 0, y: top, toJSON: () => ({}) };
}

function stubRect(el: Element, value: DOMRect) {
  vi.spyOn(el as HTMLElement, "getBoundingClientRect").mockReturnValue(value);
}

function buildRoom() {
  const main = document.createElement("div");
  const rail = Object.assign(document.createElement("div"), { className: "rl-rail" });
  const actions = Object.assign(document.createElement("div"), { className: "rl-actions" });
  main.append(rail, actions);
  document.body.append(main);
  return { main, rail, actions };
}

describe("measureBottomBarsClearance", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("chừa chỗ cho cả hàng công cụ lẫn thanh nút ở đáy (điện thoại 390px)", () => {
    const { main, rail, actions } = buildRoom();
    stubRect(main, rect(0, 390, 700));
    stubRect(rail, rect(580, 390, 56));
    stubRect(actions, rect(636, 390, 64));
    expect(measureBottomBarsClearance(main)).toBe(120);
  });

  it("bỏ qua cột công cụ dọc bên phải ở màn hình rộng", () => {
    const { main, rail, actions } = buildRoom();
    stubRect(main, rect(0, 1280, 700));
    stubRect(rail, rect(0, 72, 700));
    stubRect(actions, rect(630, 1000, 70));
    expect(measureBottomBarsClearance(main)).toBe(70);
  });

  it("không có thanh nào thì không chừa", () => {
    const main = document.createElement("div");
    document.body.append(main);
    stubRect(main, rect(0, 390, 700));
    expect(measureBottomBarsClearance(main)).toBe(0);
  });
});

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  const clearance = useClearOfBottomBars(ref);
  return <div ref={ref} data-testid="probe">{clearance}</div>;
}

describe("useClearOfBottomBars", () => {
  afterEach(() => vi.restoreAllMocks());

  it("trả 0 khi vùng chứa chưa có thanh nào", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe("0");
  });
});
