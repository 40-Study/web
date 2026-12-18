import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";

vi.mock("./report-content-dialog", () => ({
  ReportContentDialog: ({ targetId }: { targetId: string }) => <div data-testid="report-dialog">{targetId}</div>,
}));

import { ReportContentButton } from "./report-content-button";

const signIn = (id: string) =>
  useAuthStore.setState({ isAuthenticated: true, user: { id, email: "a@b.c", name: "A" } });

afterEach(() => useAuthStore.setState({ isAuthenticated: false, user: null }));

describe("ReportContentButton", () => {
  it("khách chưa đăng nhập không thấy nút", () => {
    render(<ReportContentButton targetType="course" targetId="c1" />);
    expect(screen.queryByRole("button", { name: "Báo cáo nội dung" })).toBeNull();
  });

  it("giảng viên chủ khoá không thấy nút", () => {
    signIn("teacher-1");
    render(<ReportContentButton targetType="course" targetId="c1" ownerId="teacher-1" />);
    expect(screen.queryByRole("button", { name: "Báo cáo nội dung" })).toBeNull();
  });

  it("học viên đã đăng nhập bấm nút thì mở hộp thoại cho đúng khoá", () => {
    signIn("student-1");
    render(<ReportContentButton targetType="course" targetId="c1" ownerId="teacher-1" />);
    expect(screen.queryByTestId("report-dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Báo cáo nội dung" }));
    expect(screen.getByTestId("report-dialog")).toHaveTextContent("c1");
  });
});
