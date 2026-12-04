import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RandomPickerModal } from "./HostTools";

const items = ["An", "Bình", "Chi", "Dũng", "Em"].map((name) => ({ identity: name, name }));
const base = {
  isHost: true, items, winnerIndex: null, spinId: 0, position: { x: 0, y: 0 }, mode: "room" as const,
  rosterStatus: "ready" as const, onClose: () => {},
};

function wheelRotation(container: HTMLElement) {
  const svg = container.querySelector("svg[width='280']") as SVGElement;
  const m = /rotate\((-?[\d.]+)deg\)/.exec(svg.style.transform);
  return m ? parseFloat(m[1]) : NaN;
}

describe("RandomPickerModal", () => {
  it("kim dừng đúng ô của người trúng", () => {
    const { container, rerender } = render(<RandomPickerModal {...base} />);
    rerender(<RandomPickerModal {...base} winnerIndex={3} spinId={1} isSpinning />);
    const angleUnderPointer = (((360 - wheelRotation(container)) % 360) + 360) % 360;
    expect(Math.floor(angleUnderPointer / (360 / items.length))).toBe(3);
  });

  it("nhãn đếm đúng số ô và có hai chế độ cho giáo viên", () => {
    const onModeChange = vi.fn();
    render(<RandomPickerModal {...base} onModeChange={onModeChange} />);
    expect(screen.getByText("5 học sinh")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Trong phòng" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Cả lớp" }));
    expect(onModeChange).toHaveBeenCalledWith("class");
  });

  it("học sinh không thấy nút chọn chế độ và nút quay", () => {
    render(<RandomPickerModal {...base} isHost={false} />);
    expect(screen.queryByRole("button", { name: "Cả lớp" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Quay ngẫu nhiên" })).toBeNull();
  });

  it("danh sách rỗng: khoá nút quay và nói rõ lý do", () => {
    render(<RandomPickerModal {...base} items={[]} />);
    expect((screen.getByRole("button", { name: "Quay ngẫu nhiên" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("Chưa có học sinh nào trong phòng");
    expect(screen.getByText("0 học sinh")).toBeTruthy();
  });

  it("cả lớp lỗi tải: có nút Thử lại", () => {
    const onReloadRoster = vi.fn();
    render(<RandomPickerModal {...base} items={[]} mode="class" rosterStatus="error" onReloadRoster={onReloadRoster} />);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onReloadRoster).toHaveBeenCalled();
  });
});
