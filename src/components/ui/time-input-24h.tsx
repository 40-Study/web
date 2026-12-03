"use client";

import * as React from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { isValidTime24h, maskTimeDraft, parsePastedTime, sanitizeAfterDeletion } from "@/lib/time-of-day-24h";

export interface TimeInput24hProps
  extends Omit<InputProps, "type" | "value" | "onChange" | "inputMode" | "maxLength" | "pattern"> {
  /** "HH:mm" 24 giờ, hoặc "" khi chưa nhập / đang gõ dở. */
  value: string;
  /** Gọi với "HH:mm" hợp lệ, hoặc "" khi nội dung chưa thành một giờ hợp lệ. */
  onValueChange: (value: string) => void;
}

/** Vị trí con trỏ sau khi định dạng: giữ nguyên số chữ số đứng trước con trỏ. */
function caretAfterDigits(text: string, digitsBefore: number): number {
  if (digitsBefore <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i])) seen += 1;
    if (seen === digitsBefore) return i + 1;
  }
  return text.length;
}

/**
 * Ô nhập giờ luôn ở dạng 24 giờ "HH:mm", không phụ thuộc locale của trình duyệt (khác `<input type="time">` hiện SA/CH
 * ở máy dùng locale 12 giờ, nơi "12:50 SA" thật ra là 00:50). Gõ "1150" tự thành "11:50", "9" thành "09". Bản nháp
 * dở dang hoặc ngoài khoảng (vd "11:5", "25:30") luôn hiện trạng thái lỗi, không bao giờ tự sửa thành giờ khác.
 * Dán giờ 12 giờ ("12:50 SA", "1:30 CH") được đổi sang 24 giờ; văn bản lạ bị từ chối. Giá trị gửi API vẫn là "HH:mm".
 */
export const TimeInput24h = React.forwardRef<HTMLInputElement, TimeInput24hProps>(
  ({ value, onValueChange, onBlur, className, "aria-invalid": ariaInvalid, title, ...props }, forwardedRef) => {
    const [draft, setDraft] = React.useState(value);
    const [blurred, setBlurred] = React.useState(false);
    const [pasteRejected, setPasteRejected] = React.useState(false);
    // Giá trị cuối cùng ô này báo lên cha: chỉ khi cha đổi giá trị theo cách khác (đặt lại form, đổi buổi) mới ghi đè bản nháp.
    const lastEmitted = React.useRef(value);
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const pendingCaret = React.useRef<number | null>(null);

    const setRefs = (node: HTMLInputElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    };

    React.useEffect(() => {
      if (value !== lastEmitted.current) {
        lastEmitted.current = value;
        setDraft(value);
        setBlurred(false);
        setPasteRejected(false);
      }
    }, [value]);

    React.useLayoutEffect(() => {
      if (pendingCaret.current !== null && innerRef.current && document.activeElement === innerRef.current) {
        innerRef.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
      }
      pendingCaret.current = null;
    });

    const emit = (next: string) => {
      lastEmitted.current = next;
      if (next !== value) onValueChange(next);
    };

    const applyDraft = (next: string) => {
      setDraft(next);
      setPasteRejected(false);
      emit(isValidTime24h(next) ? next : "");
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const caret = e.target.selectionStart ?? raw.length;
      const inputType = (e.nativeEvent as InputEvent).inputType;
      const deleting = Boolean(inputType?.startsWith("delete"));
      const next = deleting ? sanitizeAfterDeletion(raw) : maskTimeDraft(raw);
      // Con trỏ ở cuối (gõ liền) thì để trình duyệt tự đặt; ở giữa thì giữ đúng vị trí sau khi định dạng lại.
      if (next !== raw && caret < raw.length) {
        pendingCaret.current = caretAfterDigits(next, raw.slice(0, caret).replace(/\D/g, "").length);
      }
      applyDraft(next);
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      const parsed = parsePastedTime(e.clipboardData.getData("text"));
      if (parsed === null) {
        setDraft("");
        setPasteRejected(true);
        emit("");
        return;
      }
      applyDraft(parsed);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      setBlurred(true);
      onBlur?.(e);
    };

    const malformed = pasteRejected || (draft !== "" && !isValidTime24h(draft) && (blurred || draft.length === 5));
    const invalid = (ariaInvalid && ariaInvalid !== "false") || malformed;

    return (
      <Input
        {...props}
        ref={setRefs}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        placeholder={props.placeholder ?? "HH:mm"}
        title={title ?? "Giờ 24 giờ, dạng HH:mm (vd. 13:30)"}
        value={draft}
        onChange={handleChange}
        onPaste={handlePaste}
        onBlur={handleBlur}
        aria-invalid={invalid ? true : ariaInvalid}
        className={cn(
          "aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/40",
          className,
        )}
      />
    );
  },
);
TimeInput24h.displayName = "TimeInput24h";
