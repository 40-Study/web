"use client";

import { useCallback, useEffect, useState } from "react";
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
    <div role="group" aria-label="Bố cục màn hình" className="code-layout-toggle">
      {CODE_WORKSPACE_LAYOUTS.map((l) => (
        <button key={l.id} type="button" aria-pressed={value === l.id} onClick={() => onChange(l.id)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
