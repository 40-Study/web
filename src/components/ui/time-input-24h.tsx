"use client";

import * as React from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { completeTimeDraft, isValidTime24h, maskTimeDraft } from "@/lib/time-of-day-24h";

export interface TimeInput24hProps
  extends Omit<InputProps, "type" | "value" | "onChange" | "inputMode" | "maxLength" | "pattern"> {
  /** "HH:mm" 24 giờ, hoặc "" khi chưa nhập / đang gõ dở. */
  value: string;
  /** Gọi với "HH:mm" hợp lệ, hoặc "" khi nội dung chưa thành một giờ hợp lệ. */
  onValueChange: (value: string) => void;
}

/**
 * Ô nhập giờ luôn ở dạng 24 giờ "HH:mm", không phụ thuộc locale của trình duyệt (khác `<input type="time">` hiện SA/CH
 * ở máy dùng locale 12 giờ, nơi "12:50 SA" thật ra là 00:50). Gõ "1150" tự thành "11:50", "9" thành "09"; rời ô thì
 * hoàn thiện "9" → "09:00". Giá trị gửi lên API vẫn là "HH:mm".
 */
export const TimeInput24h = React.forwardRef<HTMLInputElement, TimeInput24hProps>(
  ({ value, onValueChange, onBlur, "aria-invalid": ariaInvalid, title, ...props }, ref) => {
    const [draft, setDraft] = React.useState(value);
    const [blurred, setBlurred] = React.useState(false);
    // Giá trị cuối cùng ô này báo lên cha: chỉ khi cha đổi giá trị theo cách khác (đặt lại form, đổi buổi) mới ghi đè bản nháp.
    const lastEmitted = React.useRef(value);

    React.useEffect(() => {
      if (value !== lastEmitted.current) {
        lastEmitted.current = value;
        setDraft(value);
        setBlurred(false);
      }
    }, [value]);

    const emit = (next: string) => {
      lastEmitted.current = next;
      if (next !== value) onValueChange(next);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const masked = maskTimeDraft(e.target.value);
      setDraft(masked);
      emit(isValidTime24h(masked) ? masked : "");
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      const completed = completeTimeDraft(draft);
      if (completed) {
        setDraft(completed);
        emit(completed);
      }
      setBlurred(true);
      onBlur?.(e);
    };

    const malformed = draft !== "" && !isValidTime24h(draft) && (blurred || draft.length === 5);

    const invalid = (ariaInvalid && ariaInvalid !== "false") || malformed;

    return (
      <Input
        {...props}
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        placeholder={props.placeholder ?? "HH:mm"}
        title={title ?? "Giờ 24 giờ, dạng HH:mm (vd. 13:30)"}
        value={draft}
        onChange={handleChange}
        onBlur={handleBlur}
        aria-invalid={invalid ? true : ariaInvalid}
      />
    );
  },
);
TimeInput24h.displayName = "TimeInput24h";
