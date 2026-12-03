"use client";

import { useCallback, useEffect, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  CODE_WORKSPACE_LAYOUTS,
  readWorkspaceLayout,
  writeWorkspaceLayout,
  type CodeWorkspaceLayout,
} from "./editor-preferences";

/** Bố cục chia màn hình đã nhớ (G11). Đọc sau mount để HTML server và client khớp nhau. */
export function useCodeWorkspaceLayout() {
  const [layout, setLayout] = useState<CodeWorkspaceLayout>("problem-code");
  useEffect(() => setLayout(readWorkspaceLayout()), []);
  const choose = useCallback((next: CodeWorkspaceLayout) => {
    setLayout(next);
    writeWorkspaceLayout(next);
  }, []);
  return [layout, choose] as const;
}

/** Nút chọn bố cục: Đề | Code, Code | Kết quả, Xếp dọc. Ẩn ở ≤ 900px (màn hẹp luôn một cột). */
export function CodeLayoutToggle({
  value,
  onChange,
}: {
  value: CodeWorkspaceLayout;
  onChange: (layout: CodeWorkspaceLayout) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      // Radix trả "" khi bấm lại mục đang chọn: giữ nguyên bố cục hiện tại như nhóm nút chọn một.
      onValueChange={(next) => next && onChange(next as CodeWorkspaceLayout)}
      aria-label="Bố cục màn hình"
      className="code-layout-toggle gap-0"
    >
      {CODE_WORKSPACE_LAYOUTS.map((l) => (
        <ToggleGroupItem
          key={l.id}
          value={l.id}
          size="sm"
          className="h-7 min-w-0 rounded-none px-2 text-[11px] font-normal text-muted-foreground first:border-l-0 [&:not(:first-child)]:border-l [&:not(:first-child)]:border-input data-[state=on]:bg-[#effaf4] data-[state=on]:font-semibold data-[state=on]:text-[#087a50] dark:data-[state=on]:bg-[#12392b] dark:data-[state=on]:text-[#6ee7b7]"
        >
          {l.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
