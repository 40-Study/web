import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeOpenClass } from "@/test/open-class-fixture";
import { CartItemClassPicker } from "./cart-item-class-picker";
import type { ClassPickStatus } from "@/lib/class-selection";
import type { OpenClass } from "@/services/open-class.service";

const classes: OpenClass[] = [
  makeOpenClass({ id: "k1", name: "Lớp tối" }),
  makeOpenClass({ id: "k2", name: "Lớp sáng", is_full: true, seats_left: 0 }),
];

function setup(over: Partial<React.ComponentProps<typeof CartItemClassPicker>> = {}) {
  const onChange = vi.fn();
  const props: React.ComponentProps<typeof CartItemClassPicker> = {
    courseId: "c1",
    courseTitle: "Toán 9",
    classes,
    pickedClassId: null,
    pickedClassName: null,
    status: "needs-pick" as ClassPickStatus,
    courseHref: "/courses/toan-9",
    onChange,
    ...over,
  };
  render(<CartItemClassPicker {...props} />);
  return { onChange };
}

describe("CartItemClassPicker", () => {
  it("ô chọn có tên truy cập; lớp đầy bị khoá, lớp còn chỗ kèm số chỗ", async () => {
    setup();
    await userEvent.click(screen.getByRole("combobox", { name: "Lớp học của Toán 9" }));
    expect(screen.getByRole("option", { name: "Lớp tối · Còn 18 chỗ" })).toBeTruthy();
    const full = screen.getByRole("option", { name: /Lớp sáng/ });
    expect(full.getAttribute("aria-disabled")).toBe("true");
  });

  it("chưa chọn: nhắc chọn lớp, ô đánh dấu aria-invalid và trỏ tới lời nhắc", () => {
    setup();
    const select = screen.getByRole("combobox");
    const warning = screen.getByText("Chọn lớp để thanh toán.");
    // Từng dòng KHÔNG là vùng live (giỏ có MỘT vùng live chung): lời nhắc chỉ gắn với ô chọn qua aria-describedby.
    expect(screen.queryByRole("status")).toBeNull();
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.getAttribute("aria-describedby")).toBe(warning.id);
  });

  it("đổi lớp gọi onChange(classId); chọn 'Chọn lớp…' gọi onChange(null)", async () => {
    const { onChange } = setup({ pickedClassId: "k1", pickedClassName: "Lớp tối", status: "ok" });
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: "Chọn lớp…" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("chọn một lớp còn chỗ gọi onChange(classId)", async () => {
    const { onChange } = setup({ classes: [...classes, makeOpenClass({ id: "k3", name: "Lớp chiều" })] });
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: /Lớp chiều/ }));
    expect(onChange).toHaveBeenCalledWith("k3");
  });

  it("đã chọn hợp lệ: không có cảnh báo", () => {
    setup({ pickedClassId: "k1", pickedClassName: "Lớp tối", status: "ok" });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("combobox").textContent).toContain("Lớp tối");
  });

  it("lớp đã chọn vừa hết chỗ: cảnh báo kèm tên lớp, yêu cầu chọn lớp khác", () => {
    setup({
      classes: [makeOpenClass({ id: "k1", name: "Lớp tối", is_full: true, seats_left: 0 }), makeOpenClass({ id: "k3", name: "Lớp mới" })],
      pickedClassId: "k1",
      pickedClassName: "Lớp tối",
      status: "invalid",
    });
    expect(screen.getByText(/Lớp Lớp tối đã hết chỗ hoặc không còn mở\. Chọn lớp khác để thanh toán\./)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("lớp đã chọn đóng hẳn và không còn lớp nào khác: có nút 'Bỏ lớp đã chọn'", () => {
    const { onChange } = setup({ classes: [], pickedClassId: "k9", pickedClassName: "Lớp cũ", status: "invalid" });
    fireEvent.click(screen.getByRole("button", { name: "Bỏ lớp đã chọn" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("khoá tự học chưa có lớp: không hiện gì về lớp (không còn câu 'giáo viên sẽ xếp lớp')", () => {
    setup({ classes: [], status: "not-required" });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByText(/xếp lớp/)).toBeNull();
  });

  it("khoá theo lớp chưa mở lớp: cảnh báo 'Khoá học chưa mở lớp' kèm link về trang khoá, không có ô chọn", () => {
    setup({ classes: [], status: "no-open-class" });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText(/Khoá học chưa mở lớp\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem khoá học" }).getAttribute("href")).toBe("/courses/toan-9");
  });

  it("backend không có endpoint (null) hoặc đang tải: không hiện gì", () => {
    const { container } = render(
      <CartItemClassPicker courseId="c1" courseTitle="t" classes={null} pickedClassId={null} pickedClassName={null} status="not-required" courseHref="/courses/c1" onChange={vi.fn()} />
    );
    expect(container.innerHTML).toBe("");
  });

  it("tải lỗi, chưa có dữ liệu: thông báo kèm 'Thử lại'", () => {
    const onRetry = vi.fn();
    render(
      <CartItemClassPicker courseId="c1" courseTitle="t" classes={undefined} loadFailed onRetry={onRetry} pickedClassId={null} pickedClassName={null} status="unknown" courseHref="/courses/c1" onChange={vi.fn()} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
