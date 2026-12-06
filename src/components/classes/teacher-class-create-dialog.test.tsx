import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/hooks/queries/use-auth", () => ({ useMyRoles: () => ({ data: undefined }) }));

import { classService } from "@/services/class.service";
import { TeacherClassCreateDialog } from "./teacher-class-create-dialog";

const setup = (courses: { id: string; title: string; delivery_mode?: string }[]) =>
  renderWithQuery(<TeacherClassCreateDialog open onOpenChange={vi.fn()} courses={courses} />);

beforeEach(() => {
  push.mockReset();
  vi.restoreAllMocks();
});

describe("TeacherClassCreateDialog: chỉ khoá học theo lớp mới mở lớp", () => {
  it("chỉ liệt kê khoá cohort, bỏ khoá tự học (kể cả thiếu delivery_mode)", () => {
    setup([
      { id: "a", title: "Khoá lớp A", delivery_mode: "cohort" },
      { id: "b", title: "Khoá tự học B", delivery_mode: "self_paced" },
      { id: "c", title: "Khoá cũ C" },
    ]);
    expect(screen.getByRole("button", { name: /Khoá lớp A/ })).toBeTruthy();
    expect(screen.queryByText("Khoá tự học B")).toBeNull();
    expect(screen.queryByText("Khoá cũ C")).toBeNull();
  });

  it("chọn khoá: hiện form tạo lớp thật, không chuyển trang", () => {
    setup([{ id: "a", title: "Khoá lớp A", delivery_mode: "cohort" }]);
    fireEvent.click(screen.getByRole("button", { name: /Khoá lớp A/ }));
    expect(screen.getByPlaceholderText("VD: Lớp A - K67")).toBeTruthy();
    expect(screen.getByText("Khoá học: Khoá lớp A")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("tạo lớp thành công: gọi API theo khoá đã chọn rồi chuyển sang trang lớp mới", async () => {
    const create = vi.spyOn(classService, "create").mockResolvedValue({ id: "new-class" } as never);
    setup([{ id: "a", title: "Khoá lớp A", delivery_mode: "cohort" }]);
    fireEvent.click(screen.getByRole("button", { name: /Khoá lớp A/ }));
    fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: "Lớp A - K67" } });
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/teacher/classes/new-class"));
    expect(create).toHaveBeenCalledWith("a", expect.objectContaining({ name: "Lớp A - K67" }));
  });

  it("chỉ có khoá tự học: nhắc đổi sang 'Học theo lớp', dẫn về danh sách khoá", () => {
    setup([{ id: "b", title: "Khoá tự học B", delivery_mode: "self_paced" }]);
    expect(screen.getByText(/đổi Hình thức học sang "Học theo lớp"/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đến danh sách khoá học" }).getAttribute("href")).toBe("/teacher/courses");
  });

  it("chưa có khoá nào: vẫn mời tạo khoá học", () => {
    setup([]);
    expect(screen.getByRole("link", { name: "Tạo khoá học" })).toBeTruthy();
  });
});
