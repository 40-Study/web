/**
 * Hộp "Khác" dùng chung: mục còn lại suy ra từ menu truyền vào (không liệt kê lại), tên vùng điều hướng theo khu.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Book, Calendar, Home } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/queries/use-auth", () => ({
  useMyRoles: () => ({ data: undefined }),
  useSwitchRole: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { MoreSheet, getOverflowItems } from "./more-sheet";
import { TeacherMoreSheet, getTeacherOverflowItems } from "./teacher-more-sheet";
import { TEACHER_MENU_ITEMS } from "./teacher-menu";

const MENU = [
  { label: "Trang chủ", href: "/home", icon: Home },
  { label: "Lịch", href: "/schedule", icon: Calendar },
  { label: "Điểm", href: "/my-grades", icon: Book },
];

describe("getOverflowItems", () => {
  it("bỏ mục đã có tab, giữ thứ tự menu", () => {
    expect(getOverflowItems(MENU, ["/home"]).map((i) => i.href)).toEqual(["/schedule", "/my-grades"]);
  });

  it("bản giảng viên = getOverflowItems trên TEACHER_MENU_ITEMS", () => {
    const tabs = ["/teacher/schedule", "/teacher/classes"];
    // Bản giảng viên gắn thêm badge (ReactNode) cho mục có `badgeKey`; danh sách mục giữ nguyên.
    expect(getTeacherOverflowItems(tabs).map((i) => i.href)).toEqual(getOverflowItems(TEACHER_MENU_ITEMS, tabs).map((i) => i.href));
  });
});

describe("MoreSheet", () => {
  it("liệt kê mục với tên vùng điều hướng truyền vào; chọn mục thì đóng", () => {
    const onOpenChange = vi.fn();
    render(<MoreSheet open onOpenChange={onOpenChange} items={MENU.slice(1)} navLabel="Trang học tập khác" />);
    const nav = screen.getByRole("navigation", { name: "Trang học tập khác" });
    expect(within(nav).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/schedule", "/my-grades"]);
    fireEvent.click(within(nav).getByRole("link", { name: "Lịch" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("TeacherMoreSheet giữ tên vùng 'Trang giảng viên khác'", () => {
    render(<TeacherMoreSheet open onOpenChange={vi.fn()} items={MENU} />);
    expect(screen.getByRole("navigation", { name: "Trang giảng viên khác" })).toBeTruthy();
  });
});
