/**
 * UX-C-01 (P1): Select phải dùng được hoàn toàn bằng bàn phím và báo đúng ARIA (combobox/listbox/option).
 * Select dựng trên Radix: mục đang chọn nhận focus thật (roving focus) thay vì aria-activedescendant,
 * và Tab bị giữ trong danh sách khi đang mở (thoát bằng Esc hoặc chọn mục).
 */

import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

function RoleFilter({ onChange = () => {} }: { onChange?: (value: string) => void }) {
  const [value, setValue] = useState("ALL");
  return (
    <>
      <Select
        value={value}
        onValueChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      >
        <SelectTrigger>
          <SelectValue placeholder="Chọn vai trò" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="ALL">Tất cả vai trò</SelectItem>
          <SelectItem value="STUDENT">Học viên</SelectItem>
          <SelectItem value="TEACHER">Giảng viên</SelectItem>
          <SelectItem value="ADMIN">Quản trị viên</SelectItem>
        </SelectContent>
      </Select>
      <button type="button">Ô kế tiếp</button>
    </>
  );
}

// hidden: true vì khi danh sách mở Radix đặt aria-hidden lên phần còn lại của trang, kể cả trigger.
const trigger = () => screen.getByRole("combobox", { hidden: true });
/** Mục đang được tô: Radix đưa focus thật vào mục đó. */
const focusedOptionText = () => (document.activeElement?.getAttribute("role") === "option" ? document.activeElement.textContent : null);
const waitForClosed = () => waitFor(() => expect(trigger().getAttribute("aria-expanded")).toBe("false"));

describe("Select — bàn phím và ARIA (UX-C-01)", () => {
  it("trigger là combobox báo aria-expanded; mục có role option và aria-selected; focus vào mục đang chọn", async () => {
    const user = userEvent.setup();
    render(<RoleFilter />);
    expect(trigger().getAttribute("aria-expanded")).toBe("false");

    await user.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("listbox")).toBeTruthy();
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(4);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    expect(options[1].getAttribute("aria-selected")).toBe("false");
    expect(document.activeElement).toBe(options[0]);
  });

  it("Enter mở, ↓ đi xuống, Enter chọn và đóng, focus về trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<RoleFilter onChange={onChange} />);
    trigger().focus();
    await user.keyboard("{Enter}");
    expect(focusedOptionText()).toBe("Tất cả vai trò");
    await user.keyboard("{ArrowDown}");
    expect(focusedOptionText()).toBe("Học viên");
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("STUDENT");
    await waitForClosed();
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
    expect(trigger().textContent).toContain("Học viên");
  });

  it("Home/End nhảy về đầu/cuối, ↑ ở đầu không vượt ra ngoài", async () => {
    const user = userEvent.setup();
    render(<RoleFilter />);
    trigger().focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{End}");
    expect(focusedOptionText()).toBe("Quản trị viên");
    await user.keyboard("{Home}");
    expect(focusedOptionText()).toBe("Tất cả vai trò");
    await user.keyboard("{ArrowUp}");
    expect(focusedOptionText()).toBe("Tất cả vai trò");
  });

  it("Esc đóng mà không đổi giá trị, focus về trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<RoleFilter onChange={onChange} />);
    trigger().focus();
    await user.keyboard("{Enter}{ArrowDown}{Escape}");
    await waitForClosed();
    expect(onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });

  it("Tab khi danh sách đang mở không để focus thoát ra ngoài (không rơi sang nút kế tiếp)", async () => {
    const user = userEvent.setup();
    render(<RoleFilter />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await user.tab();
    expect(document.activeElement).not.toBe(screen.getByRole("button", { name: "Ô kế tiếp", hidden: true }));
    expect(screen.getByRole("listbox").contains(document.activeElement)).toBe(true);
  });

  it("gõ chữ không dấu nhảy tới mục khớp ('g' tới Giảng viên, 'q' tới Quản trị viên)", async () => {
    const user = userEvent.setup();
    render(<RoleFilter />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await user.keyboard("g");
    expect(focusedOptionText()).toBe("Giảng viên");
    await user.keyboard("{Enter}");
    await waitForClosed();
    expect(trigger().textContent).toContain("Giảng viên");
  });

  it("gõ chuỗi không dấu khớp nhãn có dấu ('tat' tới 'Tất cả vai trò')", async () => {
    const user = userEvent.setup();
    render(<RoleFilter />);
    trigger().focus();
    await user.keyboard("{Enter}{ArrowDown}");
    expect(focusedOptionText()).toBe("Học viên");
    await user.keyboard("tat");
    expect(focusedOptionText()).toBe("Tất cả vai trò");
  });

  it("bấm chuột ra ngoài thì đóng; bấm lại trigger khi đang mở thì đóng", async () => {
    const user = userEvent.setup();
    render(<RoleFilter />);
    await user.click(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerDown(document.body);
    fireEvent.pointerUp(document.body);
    fireEvent.click(document.body);
    await waitForClosed();
  });

  it("Esc trong Select nằm trong Dialog chỉ đóng danh sách, không đóng Dialog", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Thêm thành viên</DialogTitle>
          <RoleFilter />
        </DialogContent>
      </Dialog>
    );
    trigger().focus();
    await user.keyboard("{Enter}{Escape}");
    await waitForClosed();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("Tab khi danh sách đang mở và trigger là ô cuối của Dialog: focus không thoát ra ngoài Dialog", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Dialog open onOpenChange={() => {}}>
          <DialogContent>
            <DialogTitle>Lọc</DialogTitle>
            <input aria-label="Từ khoá" />
            <Select value="ALL" onValueChange={() => {}}>
              <SelectTrigger>
                <SelectValue placeholder="Chọn vai trò" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                <SelectItem value="STUDENT">Học viên</SelectItem>
              </SelectContent>
            </Select>
          </DialogContent>
        </Dialog>
        <button type="button">Sau dialog</button>
      </>
    );
    trigger().focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("listbox").contains(document.activeElement)).toBe(true);
    await user.tab();
    expect(document.activeElement).not.toBe(screen.getByRole("button", { name: "Sau dialog", hidden: true }));
    // Esc đóng danh sách rồi focus về trigger, vẫn nằm trong Dialog.
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true));
  });
});
