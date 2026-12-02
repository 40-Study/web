import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./page-header";
import { TeacherPageHeader } from "@/components/teacher/teacher-page-header";

describe("PageHeader", () => {
  it("tiêu đề là h1, mô tả và nút hiện đúng chỗ; có link quay lại khi truyền backHref", () => {
    render(
      <PageHeader
        title="Lớp học của tôi"
        description="8 lớp đang dạy · 3 lớp đã kết thúc"
        backHref="/teacher/schedule"
        backLabel="Lịch giảng dạy"
        actions={<button type="button">+ Tạo lớp</button>}
      />
    );
    expect(screen.getByRole("heading", { level: 1, name: "Lớp học của tôi" })).toBeTruthy();
    expect(screen.getByText("8 lớp đang dạy · 3 lớp đã kết thúc")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Lịch giảng dạy" }).getAttribute("href")).toBe("/teacher/schedule");
    const actions = screen.getByTestId("page-header-actions");
    expect(actions.contains(screen.getByRole("button", { name: "+ Tạo lớp" }))).toBe(true);
    // Mobile: nút giãn đều bề ngang (một nút thì full-width), từ sm trở lên về bề rộng tự nhiên.
    expect(actions.className).toContain("[&>*]:flex-1");
    expect(actions.className).toContain("sm:[&>*]:flex-none");
  });

  it("headingLevel='h2': trang nằm trong khung đã có h1 thì tiêu đề là h2, không thêm h1", () => {
    render(<PageHeader title="Lớp A" headingLevel="h2" />);
    expect(screen.getByRole("heading", { level: 2, name: "Lớp A" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("không truyền mô tả, nút, backHref: chỉ còn tiêu đề", () => {
    const { container } = render(<PageHeader title="Đơn xin phép vắng" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Đơn xin phép vắng");
    expect(container.querySelector("a")).toBeNull();
    expect(screen.queryByTestId("page-header-actions")).toBeNull();
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });
});

describe("TeacherPageHeader (tên cũ của khu giảng viên)", () => {
  it("vẫn import được từ đường dẫn cũ và chính là PageHeader", () => {
    expect(TeacherPageHeader).toBe(PageHeader);
  });
});
