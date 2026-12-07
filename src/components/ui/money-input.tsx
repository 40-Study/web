"use client";

import * as React from "react";
import { Input, type InputProps } from "./input";
import { caretForDigitCount, countDigitsBefore, formatMoneyDigits, toPlainMoneyDigits } from "@/lib/money-input";

export interface MoneyInputProps
  extends Omit<InputProps, "value" | "onChange" | "type" | "inputMode" | "defaultValue"> {
  /** Chuỗi số thuần, không dấu chấm ("1500000"). Chuỗi rỗng = chưa nhập. */
  value: string;
  /** Nhận chuỗi số thuần (đã bỏ dấu chấm, chữ và số 0 đứng đầu) mỗi lần gõ / dán. */
  onValueChange: (plain: string) => void;
}

/**
 * Ô nhập tiền VND: hiện "1.500.000" ngay khi đang gõ, còn giá trị trả ra là "1500000" để gửi API / so sánh như số.
 * Dán "1,500,000" hay "1.500.000 đ" đều ra 1500000; con trỏ giữ đúng chỗ khi sửa giữa chuỗi.
 */
export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(
  ({ value, onValueChange, ...props }, forwardedRef) => {
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const pendingDigitsBeforeCaret = React.useRef<number | null>(null);
    const display = formatMoneyDigits(value);

    React.useImperativeHandle(forwardedRef, () => innerRef.current as HTMLInputElement);

    // Sau khi React ghi lại chuỗi đã định dạng, đặt con trỏ theo số chữ số phía trước (nếu không nó nhảy về cuối ô).
    React.useLayoutEffect(() => {
      const input = innerRef.current;
      const digits = pendingDigitsBeforeCaret.current;
      pendingDigitsBeforeCaret.current = null;
      if (!input || digits === null || document.activeElement !== input) return;
      const caret = caretForDigitCount(input.value, digits);
      input.setSelectionRange(caret, caret);
    });

    return (
      <Input
        {...props}
        ref={innerRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={display}
        onChange={(event) => {
          const raw = event.target.value;
          pendingDigitsBeforeCaret.current = countDigitsBefore(raw, event.target.selectionStart ?? raw.length);
          onValueChange(toPlainMoneyDigits(raw));
        }}
      />
    );
  }
);
MoneyInput.displayName = "MoneyInput";
