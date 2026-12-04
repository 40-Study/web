/** Ô chọn tag của form tạo/sửa khoá: trước đây không có ô nhập nên khoá nào cũng gửi tag_ids rỗng. */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tagState = vi.hoisted(() => ({
  value: { data: [] as { id: string; name: string }[], isLoading: false, isError: false },
}));
vi.mock("@/hooks/queries/use-categories", () => ({
  useCategoryList: () => ({ data: [] }),
  useTagOptions: () => tagState.value,
}));

import { CourseBasicInfoStep } from "./course-basic-info-step";
import { CourseTagsField } from "./course-tags-field";
import { initialCourseFormData } from "./course-form-model";

const TAGS = [
  { id: "t-git", name: "Git" },
  { id: "t-tw", name: "Tailwind" },
];

describe("CourseTagsField", () => {
  beforeEach(() => {
    tagState.value = { data: TAGS, isLoading: false, isError: false };
  });

  it("hiện mọi tag từ GET /tags, tag đã chọn ở trạng thái bật", () => {
    render(<CourseTagsField value={["t-tw"]} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Git" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Tailwind" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("bấm chọn thêm tag, bấm lại bỏ tag", () => {
    const onChange = vi.fn();
    const { rerender } = render(<CourseTagsField value={["t-tw"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Git" }));
    expect(onChange).toHaveBeenLastCalledWith(["t-tw", "t-git"]);

    rerender(<CourseTagsField value={["t-tw", "t-git"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Tailwind" }));
    expect(onChange).toHaveBeenLastCalledWith(["t-git"]);
  });

  it("tag đang gắn với khoá nhưng không có trong danh sách tải về vẫn hiện để không bị gỡ ngầm", () => {
    render(<CourseTagsField value={["t-old"]} onChange={vi.fn()} selectedFallback={[{ id: "t-old", name: "Cũ" }]} />);
    expect(screen.getByRole("button", { name: "Cũ" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("chưa có tag nào / lỗi tải: báo bằng chữ thay vì ô trống", () => {
    tagState.value = { data: [], isLoading: false, isError: false };
    const { rerender } = render(<CourseTagsField value={[]} onChange={vi.fn()} />);
    expect(screen.getByText(/Chưa có thẻ nào/)).toBeTruthy();
    tagState.value = { data: [], isLoading: false, isError: true };
    rerender(<CourseTagsField value={[]} onChange={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("Không tải được");
  });

  it("nằm trong bước Thông tin cơ bản: chọn tag gọi update('tag_ids', ...)", () => {
    const update = vi.fn();
    render(<CourseBasicInfoStep formData={{ ...initialCourseFormData }} update={update} />);
    fireEvent.click(screen.getByRole("button", { name: "Git" }));
    expect(update).toHaveBeenCalledWith("tag_ids", ["t-git"]);
  });
});
