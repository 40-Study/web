import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  result: { data: undefined as unknown, isSuccess: false },
}));
vi.mock("@/hooks/queries/use-classes", () => ({ useClasses: () => state.result }));

import { CourseNoActiveClassCallout } from "./course-no-active-class-callout";

function setClasses(classes: Array<{ id: string; status: string; is_ended?: boolean }>) {
  state.result = { data: classes, isSuccess: true };
}

describe("CourseNoActiveClassCallout", () => {
  const onOpen = vi.fn();
  beforeEach(() => {
    onOpen.mockClear();
    state.result = { data: undefined, isSuccess: false };
  });
  const renderIt = () => render(<CourseNoActiveClassCallout courseId="c1" onOpenClasses={onOpen} />);

  it("chưa có lớp nào: báo chờ xếp lớp và mở hộp thoại tạo lớp bằng 'Mở lớp đầu tiên'", () => {
    setClasses([]);
    renderIt();
    expect(screen.getByRole("status").textContent).toContain("Khoá học chưa có lớp nào đang mở — học viên mua khoá sẽ phải chờ xếp lớp.");
    fireEvent.click(screen.getByRole("button", { name: "Mở lớp đầu tiên" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("chỉ có lớp nháp: nhắc kích hoạt", () => {
    setClasses([{ id: "a", status: "draft" }]);
    renderIt();
    expect(screen.getByRole("status").textContent).toContain("chỉ có lớp nháp, hãy kích hoạt để học viên chọn được.");
    expect(screen.queryByRole("button", { name: "Mở lớp đầu tiên" })).toBeNull();
  });

  it("chỉ có lớp lưu trữ hoặc đã kết thúc: vẫn coi là chưa có lớp mở, không nói lớp nháp", () => {
    setClasses([{ id: "a", status: "archived" }, { id: "b", status: "active", is_ended: true }]);
    renderIt();
    expect(screen.getByRole("status").textContent).toContain("học viên mua khoá sẽ phải chờ xếp lớp.");
  });

  it("có lớp đang hoạt động: không hiện", () => {
    setClasses([{ id: "a", status: "draft" }, { id: "b", status: "active" }]);
    const { container } = renderIt();
    expect(container.textContent).toBe("");
  });

  it("đang tải hoặc lỗi tải: không báo nhầm", () => {
    const { container } = renderIt();
    expect(container.textContent).toBe("");
  });
});
