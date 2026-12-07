/**
 * Sidebar giảng viên thu gọn được thành thanh biểu tượng: nhãn chuyển sang tooltip, lựa chọn được nhớ theo phạm vi
 * (AI Studio mặc định thu gọn, trang khác mặc định mở), và vẫn dùng được khi localStorage không truy cập được.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/teacher/classes" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
vi.mock("@/stores", () => ({ useAuthStore: () => ({ user: { name: "Cô Lan", avatar: "" } }) }));
vi.mock("./teacher-nav-badges", () => ({ TeacherMenuBadgeView: () => null }));

import { TeacherSidebar } from "./teacher-sidebar";

const aside = () => screen.getByRole("complementary", { name: "Thanh điều hướng giáo viên" });
const toggle = (name: "Thu gọn menu" | "Mở rộng menu") => screen.getByRole("button", { name });

describe("TeacherSidebar thu gọn", () => {
  beforeEach(() => {
    localStorage.clear();
    nav.pathname = "/teacher/classes";
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("trang giảng viên thường: mở sẵn, nhãn hiện trong dòng, nút thu gọn", () => {
    render(<TeacherSidebar />);
    expect(aside().className).toContain("w-64");
    expect(within(aside()).getByText("Lớp học").className).not.toContain("sr-only");
    expect(toggle("Thu gọn menu").getAttribute("aria-expanded")).toBe("true");
  });

  it("thu gọn: còn thanh biểu tượng, nhãn thành tên truy cập, lựa chọn được nhớ sau khi tải lại", () => {
    const first = render(<TeacherSidebar />);
    fireEvent.click(toggle("Thu gọn menu"));
    expect(aside().className).toContain("w-14");
    expect(toggle("Mở rộng menu").getAttribute("aria-expanded")).toBe("false");
    // Nhãn vẫn là tên truy cập của link (trình đọc màn hình), chỉ ẩn về mặt hiển thị.
    expect(screen.getByRole("link", { name: "Lớp học" }).getAttribute("href")).toBe("/teacher/classes");
    expect(within(aside()).getByText("Lớp học").className).toContain("sr-only");
    expect(localStorage.getItem("teacher-sidebar-collapsed:default")).toBe("1");

    first.unmount();
    render(<TeacherSidebar />);
    expect(aside().className).toContain("w-14");
    fireEvent.click(toggle("Mở rộng menu"));
    expect(aside().className).toContain("w-64");
    expect(localStorage.getItem("teacher-sidebar-collapsed:default")).toBe("0");
  });

  it("AI Studio mặc định thu gọn; mở rộng ở Studio không đổi các trang khác và ngược lại", async () => {
    nav.pathname = "/teacher/ai";
    const view = render(<TeacherSidebar />);
    expect(aside().className).toContain("w-14");

    fireEvent.click(toggle("Mở rộng menu"));
    expect(aside().className).toContain("w-64");
    expect(localStorage.getItem("teacher-sidebar-collapsed:studio")).toBe("0");
    expect(localStorage.getItem("teacher-sidebar-collapsed:default")).toBeNull();

    // Sang trang khác: vẫn mở theo mặc định của phạm vi đó.
    nav.pathname = "/teacher/courses";
    view.rerender(<TeacherSidebar />);
    expect(aside().className).toContain("w-64");
    fireEvent.click(toggle("Thu gọn menu"));

    // Quay lại Studio: giữ lựa chọn riêng của Studio (đang mở).
    nav.pathname = "/teacher/ai";
    view.rerender(<TeacherSidebar />);
    expect(aside().className).toContain("w-64");
  });

  it("tải lại với trạng thái đã nhớ: áp dụng ngay không chuyển động, rồi mới bật chuyển động cho lần bấm sau", async () => {
    localStorage.setItem("teacher-sidebar-collapsed:default", "1");
    render(<TeacherSidebar />);
    // Đã đọc giá trị nhớ (thu gọn) nhưng chưa có transition nên không thấy trượt từ mặc định.
    expect(aside().className).toContain("w-14");
    expect(aside().className).not.toContain("transition-all");
    await waitFor(() => expect(aside().className).toContain("transition-all"));
    fireEvent.click(toggle("Mở rộng menu"));
    expect(aside().className).toContain("w-64");
    expect(aside().className).toContain("transition-all");
  });

  it("trang con của Studio cũng thuộc phạm vi Studio, trang chỉ có tiền tố giống tên thì không", () => {
    nav.pathname = "/teacher/ai/history";
    const view = render(<TeacherSidebar />);
    expect(aside().className).toContain("w-14");
    nav.pathname = "/teacher/aiming";
    view.rerender(<TeacherSidebar />);
    expect(aside().className).toContain("w-64");
  });

  it("chỉ ở AI Studio thanh chạy từ đỉnh màn hình và có logo; trang khác dưới Header, không logo", () => {
    nav.pathname = "/teacher/ai";
    const studio = render(<TeacherSidebar />);
    expect(aside().className).toContain("top-0 h-dvh");
    expect(screen.getByRole("link", { name: "ForteX" })).toBeTruthy();
    studio.unmount();
    nav.pathname = "/teacher/classes";
    render(<TeacherSidebar />);
    expect(aside().className).toContain("top-16");
    expect(screen.queryByRole("link", { name: "ForteX" })).toBeNull();
  });

  it("thu gọn: rê chuột lên một biểu tượng hiện nhãn trong tooltip", async () => {
    nav.pathname = "/teacher/ai";
    render(<TeacherSidebar />);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await userEvent.hover(screen.getByRole("link", { name: "Lớp học" }));
    expect((await screen.findByRole("tooltip")).textContent).toBe("Lớp học");
  });

  it("thu gọn: lấy nét bằng bàn phím cũng hiện tooltip, nút mở rộng có nhãn riêng", async () => {
    nav.pathname = "/teacher/ai";
    render(<TeacherSidebar />);
    // Ở Studio, logo ForteX là điểm dừng đầu tiên của thanh.
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "ForteX" }));
    await userEvent.tab();
    expect(document.activeElement?.getAttribute("href")).toBe("/teacher/ai");
    expect((await screen.findByRole("tooltip")).textContent).toBe("AI Studio");
    await userEvent.hover(toggle("Mở rộng menu"));
    await waitFor(() => expect(screen.getAllByRole("tooltip").some((t) => t.textContent === "Mở rộng menu")).toBe(true));
  });

  it("localStorage ném lỗi (chế độ riêng tư, đầy bộ nhớ): vẫn thu gọn / mở rộng được trong phiên", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    render(<TeacherSidebar />);
    expect(aside().className).toContain("w-64");
    fireEvent.click(toggle("Thu gọn menu"));
    expect(aside().className).toContain("w-14");
    fireEvent.click(toggle("Mở rộng menu"));
    expect(aside().className).toContain("w-64");
  });

  it("nút thu gọn / mở rộng nằm trên mép phải thanh (không nằm trong dòng, không đè nội dung) ở cả hai trạng thái", () => {
    render(<TeacherSidebar />);
    for (const name of ["Thu gọn menu", "Mở rộng menu"] as const) {
      const cls = toggle(name).className;
      expect(cls).toContain("absolute");
      expect(cls).toContain("-right-3");
      expect(cls).toContain("top-1/2");
      expect(within(screen.getByRole("navigation", { name: "Menu giáo viên" })).queryByRole("button", { name })).toBeNull();
      fireEvent.click(toggle(name));
    }
  });

  it("mục đang xem vẫn có aria-current", () => {
    nav.pathname = "/teacher/courses";
    render(<TeacherSidebar />);
    expect(screen.getByRole("link", { name: "Quản lý khoá học" }).getAttribute("aria-current")).toBe("page");
  });
});
