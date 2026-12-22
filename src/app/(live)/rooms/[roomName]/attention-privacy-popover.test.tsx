import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { readPulseSharing } from "@/lib/pulse-sharing-preference";
import { AttentionPrivacyPopover } from "./attention-privacy-popover";

beforeEach(() => window.localStorage.clear());

describe("AttentionPrivacyPopover", () => {
  it("nút Riêng tư luôn có; mở ra giải thích cái gì được đo, ai xem, không có hình ảnh", () => {
    render(<AttentionPrivacyPopover />);
    fireEvent.click(screen.getByRole("button", { name: /quyền riêng tư/i }));
    const text = screen.getByTestId("attention-privacy").textContent ?? "";
    expect(text).toMatch(/trạng thái tập trung/);
    expect(text).toMatch(/Không có hình ảnh hay video nào rời khỏi máy bạn/);
    expect(text).toMatch(/giáo viên của lớp này/);
    // Phụ huynh nhận cảnh báo giữa buổi (backend live_focus_parent_alert): học sinh phải được biết và biết cách tắt.
    expect(text).toMatch(/Phụ huynh đã liên kết chỉ nhận một thông báo ngắn/);
    expect(text).toMatch(/phụ huynh không nhận thông báo giữa buổi/);
  });

  it("công tắc mặc định bật; tắt thì lưu lựa chọn để máy phát nhịp ngừng gửi", () => {
    render(<AttentionPrivacyPopover />);
    fireEvent.click(screen.getByRole("button", { name: /quyền riêng tư/i }));
    const toggle = screen.getByRole("switch", { name: /chia sẻ trạng thái chú ý/i });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(readPulseSharing()).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(readPulseSharing()).toBe(false);
    expect(screen.getByText(/Đã tắt: giáo viên không còn nhận/)).toBeTruthy();
    fireEvent.click(toggle);
    expect(readPulseSharing()).toBe(true);
  });
});
