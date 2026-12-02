import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { classService } from "@/services/class.service";
import { ClassCreateForm } from "./class-create-form";
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/hooks/queries/use-auth", () => ({ useMyRoles: () => ({ data: { roles: [] } }) }));

beforeEach(() => vi.restoreAllMocks());
function renderForm() {
  renderWithQuery(<ClassCreateForm courseId="course-1" deliveryMode="cohort" onCreated={vi.fn()} />);
  fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: "Lớp QA" } });
}
describe("class capacity must not be silently truncated", () => {
  it.each(["3.5", "1e2", "0", "-2", "9007199254740993"])(
    "blocks invalid capacity %s without creating a class",
    (value) => {
      const create = vi.spyOn(classService, "create").mockResolvedValue({ id: "c1" } as never);
      renderForm();
      fireEvent.change(screen.getByPlaceholderText("30"), { target: { value } });
      expect(screen.getByRole("alert").textContent).toContain("số nguyên lớn hơn 0");
      expect((screen.getByRole("button", { name: /Tạo lớp/ }) as HTMLButtonElement).disabled).toBe(
        true
      );
      fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
      expect(create).not.toHaveBeenCalled();
    }
  );
  it("sends the exact valid capacity and clears the validation error after correcting a decimal", async () => {
    const create = vi.spyOn(classService, "create").mockResolvedValue({ id: "c1" } as never);
    renderForm();
    const field = screen.getByPlaceholderText("30");
    fireEvent.change(field, { target: { value: "3.5" } });
    fireEvent.change(field, { target: { value: "200" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        "course-1",
        expect.objectContaining({ max_students: 200 })
      )
    );
  });
  it("keeps an empty capacity optional", async () => {
    const create = vi.spyOn(classService, "create").mockResolvedValue({ id: "c1" } as never);
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: /Tạo lớp/ }));
    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        "course-1",
        expect.objectContaining({ max_students: undefined })
      )
    );
  });
});
