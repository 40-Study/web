/** Radio "Hình thức học" (contract course-delivery-mode, Web mục 1): hai lựa chọn, mặc định tự học, đổi gửi đúng giá trị. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/queries/use-categories", () => ({ useCategoryList: () => ({ data: [] }) }));

import { CourseBasicInfoStep } from "./course-basic-info-step";
import { CourseDeliveryModeField } from "./course-delivery-mode-field";
import { initialCourseFormData } from "./course-form-model";

describe("CourseDeliveryModeField", () => {
  it("là nhóm radio tên 'Hình thức học' với đúng hai lựa chọn kèm mô tả", () => {
    render(<CourseDeliveryModeField value="self_paced" onChange={vi.fn()} />);
    expect(screen.getByRole("radiogroup", { name: "Hình thức học" })).toBeTruthy();
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios).toHaveLength(2);
    expect(screen.getByRole("radio", { name: "Tự học — học viên học qua video, mua là học ngay" })).toBeTruthy();
    expect(
      screen.getByRole("radio", { name: "Học theo lớp — học viên học theo lớp có lịch; chỉ bán khi có lớp đang mở" })
    ).toBeTruthy();
  });

  it("chỉ chọn lựa chọn đang giữ giá trị", () => {
    const { rerender } = render(<CourseDeliveryModeField value="self_paced" onChange={vi.fn()} />);
    expect((screen.getByRole("radio", { name: /^Tự học/ }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("radio", { name: /^Học theo lớp/ }) as HTMLInputElement).checked).toBe(false);
    rerender(<CourseDeliveryModeField value="cohort" onChange={vi.fn()} />);
    expect((screen.getByRole("radio", { name: /^Học theo lớp/ }) as HTMLInputElement).checked).toBe(true);
  });

  it("chọn 'Học theo lớp' báo onChange('cohort'); chọn lại lựa chọn đang chọn không báo", () => {
    const onChange = vi.fn();
    render(<CourseDeliveryModeField value="self_paced" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: /^Tự học/ }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio", { name: /^Học theo lớp/ }));
    expect(onChange).toHaveBeenCalledWith("cohort");
  });

  it("các radio chung một nhóm (cùng name) nên bàn phím chỉ dừng một điểm Tab", () => {
    render(<CourseDeliveryModeField value="self_paced" onChange={vi.fn()} />);
    const names = new Set((screen.getAllByRole("radio") as HTMLInputElement[]).map((r) => r.name));
    expect(names.size).toBe(1);
    expect([...names][0]).not.toBe("");
  });
});

describe("CourseBasicInfoStep — hình thức học", () => {
  it("form khoá mới mặc định tự học và đổi sang học theo lớp qua update('delivery_mode')", () => {
    const update = vi.fn();
    render(<CourseBasicInfoStep formData={initialCourseFormData} update={update} />);
    expect((screen.getByRole("radio", { name: /^Tự học/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: /^Học theo lớp/ }));
    expect(update).toHaveBeenCalledWith("delivery_mode", "cohort");
  });
});
