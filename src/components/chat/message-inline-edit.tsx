"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Sửa tin tại chỗ: Enter lưu, Esc huỷ. Không đổi nội dung thì chỉ đóng, không gọi API. */
export function MessageInlineEdit({
  initial,
  isSaving,
  onSave,
  onCancel,
}: {
  initial: string;
  isSaving: boolean;
  onSave: (content: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);
  const trimmed = value.trim();
  const submit = () => {
    if (!trimmed || isSaving) return;
    if (trimmed === initial.trim()) onCancel();
    else onSave(trimmed);
  };
  return (
    <div className="flex items-center gap-1">
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter") submit();
          if (e.key === "Escape") onCancel();
        }}
        aria-label="Sửa tin nhắn"
        className="h-8 min-w-0 flex-1 text-sm"
      />
      <Button type="button" size="sm" className="h-8 px-3" onClick={submit} disabled={!trimmed || isSaving}>
        Lưu
      </Button>
      <Button type="button" size="sm" variant="ghost" className="h-8 px-3" onClick={onCancel}>
        Huỷ
      </Button>
    </div>
  );
}
