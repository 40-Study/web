"use client";

import { useLayoutEffect, useRef } from "react";

/** OpenDesign edit-mode/bridge.ts text session, adapted to structured React slides.
 * Keep the DOM caret while typing; Enter commits and Escape restores this session.
 * React receives plain text only, so edits also reach exports and saved versions.
 */
export function SlideText({
  value,
  label,
  maxLength,
  onChange,
}: {
  value: string;
  label: string;
  maxLength: number;
  onChange?: (value: string) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const original = useRef(value);
  const editable = onChange !== undefined;
  useLayoutEffect(() => {
    if (ref.current && document.activeElement !== ref.current) ref.current.textContent = value;
  }, [value, editable]);
  if (!onChange) return <>{value}</>;
  return (
    <span
      ref={ref}
      className="od-slide-editable"
      role="textbox"
      aria-label={label}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      onFocus={() => {
        original.current = value;
      }}
      onInput={(event) => {
        const element = event.currentTarget;
        const text = (element.textContent ?? "").slice(0, maxLength);
        if (text !== element.textContent) element.textContent = text;
        onChange(text);
      }}
      onBlur={(event) => {
        const text = (event.currentTarget.textContent ?? "").trim();
        event.currentTarget.textContent = text;
        if (text !== value) onChange(text);
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.textContent = original.current;
          onChange(original.current);
          event.currentTarget.blur();
        } else if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
