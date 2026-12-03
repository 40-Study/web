/**
 * Giờ bắt đầu buổi live luôn là 24 giờ HH:mm hợp lệ: trống hoặc sai (25:30) thì nút tạo bị chặn kèm lý do,
 * không bao giờ gọi onSubmit với giờ rỗng (backend sẽ tạo buổi live không có lịch).
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { clickTab } from "@/test/utils";
import { describe, expect, it, vi } from "vitest";
import { LiveSessionModal } from "./live-session-modal";

describe("LiveSessionModal — giờ bắt đầu 24 giờ", () => {
  it("giờ sai chặn nút tạo; sửa lại thì gửi đúng HH:mm", () => {
    const onSubmit = vi.fn();
    render(<LiveSessionModal open onOpenChange={vi.fn()} onSubmit={onSubmit} initialData={{ title: "Buổi 1", date: "2026-12-10" }} />);

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Lịch/ }), { button: 0 });
    clickTab(screen.getByRole("tab", { name: /Lịch/ }));
    const time = screen.getByLabelText("Giờ bắt đầu") as HTMLInputElement;
    expect(time.value).toBe("20:00");

    fireEvent.change(time, { target: { value: "2530" } });
    expect(time.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Nhập giờ bắt đầu dạng 24 giờ/)).toBeTruthy();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Cài đặt/ }), { button: 0 });
    clickTab(screen.getByRole("tab", { name: /Cài đặt/ }));
    const submit = screen.getByRole("button", { name: "Tạo buổi học trực tiếp" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(submit);
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Lịch/ }), { button: 0 });
    clickTab(screen.getByRole("tab", { name: /Lịch/ }));
    fireEvent.change(screen.getByLabelText("Giờ bắt đầu"), { target: { value: "0050" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Cài đặt/ }), { button: 0 });
    clickTab(screen.getByRole("tab", { name: /Cài đặt/ }));
    fireEvent.click(screen.getByRole("button", { name: "Tạo buổi học trực tiếp" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ startTime: "00:50" });
  });
});
