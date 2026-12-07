/**
 * Ô giá là ô nhập tiền (MoneyInput): hiện "1.200.000" khi đang gõ, chỉ nhận chữ số nên "1e", "-", "abc" không vào được
 * ô (không còn chuỗi rác trôi tới bộ kiểm), còn giá trị trong form luôn là số thuần.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { CoursePricingStep } from "./course-pricing-step";
import { initialCourseFormData, type CourseFormData } from "./course-form-model";

let latest: CourseFormData = initialCourseFormData;

function Harness({ start }: { start?: Partial<CourseFormData> }) {
  const [form, setForm] = useState<CourseFormData>({ ...initialCourseFormData, is_free: false, ...start });
  latest = form;
  return <CoursePricingStep formData={form} update={(k, v) => setForm((f) => ({ ...f, [k]: v }))} />;
}

const priceInput = () => screen.getByPlaceholderText("1.200.000") as HTMLInputElement;
const saleInput = () => screen.getByPlaceholderText("890.000") as HTMLInputElement;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

describe("CoursePricingStep — nhập giá qua ô (Q7-T02/T03)", () => {
  it("ô giá là text + inputMode numeric (không phải number)", () => {
    render(<Harness />);
    for (const el of [priceInput(), saleInput()]) {
      expect(el.type).toBe("text");
      expect(el.inputMode).toBe("numeric");
    }
  });

  it("gõ giá bán: ô hiện dấu chấm hàng nghìn, form giữ số thuần", () => {
    render(<Harness />);
    type(priceInput(), "1200000");
    expect(priceInput().value).toBe("1.200.000");
    expect(latest.price).toBe("1200000");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["1e", "-", "abc"])("ký tự không phải chữ số (%s) không vào được ô giá khuyến mãi", (value) => {
    render(<Harness start={{ price: "500000" }} />);
    type(saleInput(), value);
    expect(saleInput().value).toBe(value === "1e" ? "1" : "");
    expect(latest.discount_price).toBe(value === "1e" ? "1" : "");
  });

  it("giá khuyến mãi không thấp hơn giá bán: hiện lỗi tại ô", () => {
    render(<Harness start={{ price: "500000" }} />);
    type(saleInput(), "500000");
    expect(saleInput().value).toBe("500.000");
    expect(saleInput().getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toMatch(/Giá khuyến mãi phải/);
  });

  it("giá bán bằng 0: báo hãy nhập giá", () => {
    render(<Harness />);
    type(priceInput(), "0");
    expect(priceInput().getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBeTruthy();
  });

  it("số nguyên hợp lệ: không lỗi; ô khuyến mãi để trống: không lỗi", () => {
    render(<Harness start={{ price: "500000" }} />);
    type(saleInput(), "300000");
    expect(screen.queryByRole("alert")).toBeNull();
    type(saleInput(), "");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
