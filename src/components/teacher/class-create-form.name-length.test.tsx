/** GD1 B1c (review L3): backend đòi tên lớp 2–255 ký tự sau khi bỏ khoảng trắng; form giảng viên chặn tên 1 ký tự ở máy. */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { classService } from "@/services/class.service";
import { ClassCreateForm } from "./class-create-form";
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/hooks/queries/use-auth", () => ({ useMyRoles: () => ({ data: { roles: [] } }) }));

beforeEach(() => vi.restoreAllMocks());

describe("tên lớp tối thiểu 2 ký tự", () => {
  it("tên 1 ký tự (kể cả có khoảng trắng hai đầu): báo lỗi, khoá nút, không gọi API", () => {
    const create = vi.spyOn(classService, "create").mockResolvedValue({ id: "c1" } as never);
    renderWithQuery(<ClassCreateForm courseId="course-1" deliveryMode="cohort" onCreated={vi.fn()} />);
    const field = screen.getByPlaceholderText("VD: Lớp A - K67");
    fireEvent.change(field, { target: { value: "  A  " } });
    expect(screen.getByRole("alert").textContent).toContain("ít nhất 2 ký tự");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    const button = screen.getByRole("button", { name: /Tạo lớp/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(button);
    expect(create).not.toHaveBeenCalled();
  });

  it("tên 2 ký tự: tạo được, gửi tên đã bỏ khoảng trắng", async () => {
    const create = vi.spyOn(classService, "create").mockResolvedValue({ id: "c1" } as never);
    renderWithQuery(<ClassCreateForm courseId="course-1" deliveryMode="cohort" onCreated={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: " AB " } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    await waitFor(() => expect(create).toHaveBeenCalledWith("course-1", expect.objectContaining({ name: "AB" })));
  });
});
