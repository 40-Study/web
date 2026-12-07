/** Ô nhập tiền: hiện dấu chấm hàng nghìn khi đang gõ, giá trị trao ra là số thuần. */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MoneyInput } from "./money-input";
import { caretForDigitCount, countDigitsBefore, formatMoneyDigits, toPlainMoneyDigits } from "@/lib/money-input";

afterEach(cleanup);

function Harness({ initial = "", onPlain }: { initial?: string; onPlain?: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <MoneyInput
      aria-label="Số tiền"
      value={value}
      onValueChange={(v) => {
        setValue(v);
        onPlain?.(v);
      }}
    />
  );
}

const field = () => screen.getByLabelText("Số tiền") as HTMLInputElement;

describe("lib/money-input", () => {
  it("định dạng và rút gọn về số thuần", () => {
    expect(formatMoneyDigits("")).toBe("");
    expect(formatMoneyDigits("999")).toBe("999");
    expect(formatMoneyDigits("1000")).toBe("1.000");
    expect(formatMoneyDigits("1500000")).toBe("1.500.000");
    expect(toPlainMoneyDigits("1.500.000 ₫")).toBe("1500000");
    expect(toPlainMoneyDigits("1,500,000")).toBe("1500000");
    expect(toPlainMoneyDigits("-12a3")).toBe("123");
    expect(toPlainMoneyDigits("007")).toBe("7");
    expect(toPlainMoneyDigits("0")).toBe("0");
  });

  it("tính vị trí con trỏ theo số chữ số phía trước", () => {
    expect(countDigitsBefore("1.2", 3)).toBe(2);
    expect(caretForDigitCount("1.234", 2)).toBe(3);
    expect(caretForDigitCount("1.234", 0)).toBe(0);
    expect(caretForDigitCount("1.234", 99)).toBe(5);
  });
});

describe("MoneyInput", () => {
  it("gõ liên tiếp: ô hiện 1.500.000, giá trị trao ra là 1500000", () => {
    const onPlain = vi.fn();
    render(<Harness onPlain={onPlain} />);
    let typed = "";
    for (const ch of "1500000") {
      typed += ch;
      fireEvent.change(field(), { target: { value: formatMoneyDigits(typed.slice(0, -1)) + ch } });
    }
    expect(field().value).toBe("1.500.000");
    expect(onPlain).toHaveBeenLastCalledWith("1500000");
  });

  it("dán chuỗi có dấu phẩy / chữ: chỉ giữ chữ số", () => {
    const onPlain = vi.fn();
    render(<Harness onPlain={onPlain} />);
    fireEvent.change(field(), { target: { value: "1,200,000 đ" } });
    expect(field().value).toBe("1.200.000");
    expect(onPlain).toHaveBeenLastCalledWith("1200000");
  });

  it("giá trị ban đầu là số thuần vẫn hiện có dấu chấm; xoá hết trả chuỗi rỗng", () => {
    const onPlain = vi.fn();
    render(<Harness initial="890000" onPlain={onPlain} />);
    expect(field().value).toBe("890.000");
    fireEvent.change(field(), { target: { value: "" } });
    expect(field().value).toBe("");
    expect(onPlain).toHaveBeenLastCalledWith("");
  });

  it("là ô văn bản bàn phím số (không dùng type=number để hiện được dấu chấm)", () => {
    render(<Harness />);
    expect(field().getAttribute("type")).toBe("text");
    expect(field().getAttribute("inputmode")).toBe("numeric");
  });
});
