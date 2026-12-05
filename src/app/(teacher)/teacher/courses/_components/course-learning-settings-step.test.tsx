/** Form sửa khoá có công tắc "Học tuần tự" và ô "% xem video tối thiểu" (trước đây GV không chỉnh được). */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiCourse } from "@/services/course.service";

const mutate = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/queries/use-courses", () => ({ useUpdateCourse: () => ({ mutate, isPending: false }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// Các bước khác của form không liên quan (và kéo theo hook danh mục/tag, tải ảnh).
vi.mock("./course-basic-info-step", () => ({ CourseBasicInfoStep: () => null }));
vi.mock("./course-media-step", () => ({ CourseMediaStep: () => null }));
vi.mock("./course-pricing-step", () => ({ CoursePricingStep: () => null }));

import { CourseEditForm } from "./course-edit-form";

const baseCourse = {
  id: "course-1",
  title: "Khoá React",
  description: "Mô tả",
  is_free: true,
  price: 0,
  level: "beginner",
  language: "vi",
  sequential: false,
  min_video_pct: 90,
} as unknown as ApiCourse;

const save = () => screen.getByRole("button", { name: "Lưu thay đổi" }) as HTMLButtonElement;

describe("CourseEditForm — cài đặt học tập", () => {
  beforeEach(() => mutate.mockReset());

  it("điền sẵn từ khoá và lưu giá trị đã sửa qua PUT", () => {
    render(<CourseEditForm course={baseCourse} />);
    const sequential = screen.getByRole("switch", { name: "Học tuần tự" });
    const pct = screen.getByLabelText("% xem video tối thiểu") as HTMLInputElement;
    expect(sequential.getAttribute("aria-checked")).toBe("false");
    expect(pct.value).toBe("90");

    fireEvent.click(sequential);
    fireEvent.change(pct, { target: { value: "75" } });
    fireEvent.click(save());

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0].data).toMatchObject({ sequential: true, min_video_pct: 75 });
  });

  it("% xem video ngoài 1..100: báo lỗi tại ô và không gọi API", () => {
    render(<CourseEditForm course={baseCourse} />);
    fireEvent.change(screen.getByLabelText("% xem video tối thiểu"), { target: { value: "150" } });
    expect(screen.getAllByRole("alert")[0].textContent).toContain("từ 1 đến 100");

    fireEvent.click(save());
    expect(mutate).not.toHaveBeenCalled();
  });
});
