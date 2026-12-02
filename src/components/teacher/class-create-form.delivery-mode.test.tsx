/**
 * Chỉ khoá học theo lớp mới có lớp: khoá tự học thấy lời nhắc đổi hình thức học thay cho form, và 422 COURSE_NOT_COHORT
 * (backend chặn tạo lớp cho khoá tự học) thành câu tiếng Việt.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { ApiError } from "@/lib/errors";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/hooks/queries/use-auth", () => ({ useMyRoles: () => ({ data: undefined }) }));

import { classService } from "@/services/class.service";
import { ClassCreateForm } from "./class-create-form";

describe("ClassCreateForm theo hình thức học", () => {
  it.each([["self_paced"], [undefined]])("khoá %s: không có form, chỉ lời nhắc + link sửa hình thức học", (mode) => {
    renderWithQuery(<ClassCreateForm courseId="c1" deliveryMode={mode} onCreated={vi.fn()} />);
    expect(screen.queryByPlaceholderText("VD: Lớp A - K67")).toBeNull();
    expect(screen.getByText(/không có lớp/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sửa hình thức học" }).getAttribute("href")).toBe("/teacher/courses/c1/edit");
  });

  it("422 COURSE_NOT_COHORT khi tạo: báo câu tiếng Việt về khoá tự học", async () => {
    vi.spyOn(classService, "create").mockRejectedValueOnce(new ApiError(422, "COURSE_NOT_COHORT", "course is not cohort"));
    renderWithQuery(<ClassCreateForm courseId="c1" deliveryMode="cohort" onCreated={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText("VD: Lớp A - K67"), { target: { value: "Lớp K1" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo lớp" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("khoá tự học nên không mở lớp")));
  });
});
