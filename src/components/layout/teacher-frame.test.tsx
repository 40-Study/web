/** Khung giảng viên: Header chung có ở mọi trang trừ AI Studio, nơi Studio tự đặt hành động và banner phí sàn. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ value: "/teacher/classes" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.value }));
vi.mock("./header", () => ({ Header: () => <div data-testid="header" /> }));
vi.mock("./teacher-sidebar", () => ({ TeacherSidebar: () => <div data-testid="teacher-sidebar" /> }));
vi.mock("./bottom-nav", () => ({ BottomNav: () => <div data-testid="bottom-nav" /> }));
vi.mock("@/components/platform-fee/platform-fee-lock-guard", () => ({
  PlatformFeeLockGuard: () => <div data-testid="fee-guard" />,
}));

import { TeacherFrame } from "./teacher-frame";

describe("TeacherFrame", () => {
  afterEach(cleanup);

  it("trang giảng viên thường: có Header chung, banner phí sàn, sidebar và BottomNav", () => {
    path.value = "/teacher/classes";
    render(<TeacherFrame>nội dung</TeacherFrame>);
    expect(screen.getByTestId("header")).toBeTruthy();
    expect(screen.getByTestId("fee-guard")).toBeTruthy();
    expect(screen.getByTestId("teacher-sidebar")).toBeTruthy();
    expect(screen.getByTestId("bottom-nav")).toBeTruthy();
  });

  it("AI Studio (và trang con): không có Header chung, banner phí sàn do Studio tự đặt; sidebar và BottomNav còn", () => {
    for (const p of ["/teacher/ai", "/teacher/ai/anything"]) {
      path.value = p;
      const view = render(<TeacherFrame>nội dung</TeacherFrame>);
      expect(screen.queryByTestId("header")).toBeNull();
      expect(screen.queryByTestId("fee-guard")).toBeNull();
      expect(screen.getByTestId("teacher-sidebar")).toBeTruthy();
      expect(screen.getByTestId("bottom-nav")).toBeTruthy();
      expect(screen.getByText("nội dung")).toBeTruthy();
      view.unmount();
    }
  });

  it("đường dẫn chỉ có tiền tố giống Studio vẫn có Header chung", () => {
    path.value = "/teacher/aiming";
    render(<TeacherFrame>nội dung</TeacherFrame>);
    expect(screen.getByTestId("header")).toBeTruthy();
  });
});
