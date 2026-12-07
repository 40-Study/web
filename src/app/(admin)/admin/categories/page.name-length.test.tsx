/**
 * Backend từ chối tên danh mục > 100 ký tự; ô nhập phải chặn sẵn và có bộ đếm thay vì chỉ báo lỗi bằng toast.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/queries/use-categories", () => ({
  useCategoryList: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
  useCreateCategory: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateCategory: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteCategory: () => ({ mutate: vi.fn(), isPending: false }),
}));

import AdminCategoriesPage from "./page";

describe("AdminCategoriesPage — độ dài tên danh mục", () => {
  it("giới hạn 100 ký tự và hiện bộ đếm", () => {
    render(<AdminCategoriesPage />);
    const input = screen.getByLabelText("Tên danh mục") as HTMLInputElement;
    expect(input.maxLength).toBe(100);
    expect(screen.getByTestId("category-name-counter").textContent).toBe("0/100");
    fireEvent.change(input, { target: { value: "Lập trình" } });
    expect(screen.getByTestId("category-name-counter").textContent).toBe("9/100");
  });
});
