"use client";

import dynamic from "next/dynamic";
import "./workbench.css";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Code2 } from "lucide-react";
import { loader, type OnMount } from "@monaco-editor/react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { detectPlatform, modifierLabel } from "@/lib/keyboard-shortcut-label";
import {
  CODE_EDITOR_THEMES,
  readEditorTheme,
  writeEditorTheme,
  type CodeEditorTheme,
} from "./editor-preferences";

// Same-origin runtime and workers, including installations without access to a CDN.
loader.config({ paths: { vs: "/monaco/vs" } });
const Editor = dynamic(() => import("@monaco-editor/react"), { ssr: false });

/** Phím tắt trong trình soạn (G11, như code_sanbox): chỉ đăng ký khi nơi dùng truyền hành động tương ứng. */
export interface EditorShortcuts {
  /** Ctrl/⌘ + Enter */
  onRun?: () => void;
  /** Ctrl/⌘ + Shift + Enter */
  onSubmit?: () => void;
  /** Ctrl/⌘ + S — luôn chặn hộp thoại "lưu trang" của trình duyệt khi editor đang focus. */
  onSave?: () => void;
}

export function MonacoSourceEditor({
  value,
  onChange,
  language,
  modelPath,
  label,
  readOnly = false,
  height = "clamp(320px, 45dvh, 540px)",
  shortcuts,
}: {
  value: string;
  onChange: (value: string) => void;
  language: string;
  modelPath: string;
  label: string;
  readOnly?: boolean;
  height?: string;
  shortcuts?: EditorShortcuts;
}) {
  const [theme, setTheme] = useState<CodeEditorTheme>("light");
  const dark = theme !== "light";
  const [loadFailed, setLoadFailed] = useState(false);
  const [mod, setMod] = useState("Ctrl");
  // Monaco giữ closure của lệnh từ lúc onMount; ref để lệnh luôn gọi hành động MỚI NHẤT (code/ngôn ngữ hiện tại).
  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;
  useEffect(() => {
    setTheme(readEditorTheme());
    setMod(modifierLabel(detectPlatform()));
  }, []);
  const chooseTheme = (next: CodeEditorTheme) => {
    setTheme(next);
    writeEditorTheme(next);
  };
  const handleMount: OnMount = (editor, monaco) => {
    const { CtrlCmd, Shift } = monaco.KeyMod;
    const { Enter, KeyS } = monaco.KeyCode;
    // Chỉ chiếm Ctrl+Enter khi có hành động: nơi khác (cuộc thi) giữ phím mặc định của Monaco (chèn dòng dưới).
    if (shortcutsRef.current?.onRun) editor.addCommand(CtrlCmd | Enter, () => shortcutsRef.current?.onRun?.());
    if (shortcutsRef.current?.onSubmit)
      editor.addCommand(CtrlCmd | Shift | Enter, () => shortcutsRef.current?.onSubmit?.());
    editor.addCommand(CtrlCmd | KeyS, () => shortcutsRef.current?.onSave?.());
  };
  const hints = [
    shortcuts?.onRun && `${mod}+Enter chạy`,
    shortcuts?.onSubmit && `${mod}+Shift+Enter nộp`,
    shortcuts?.onSave && `${mod}+S lưu`,
  ].filter(Boolean);
  // Editor tự gọi loader.init() nhưng chỉ ghi console khi lỗi, nên màn hình kẹt ở "Đang tải Monaco…".
  // init() trả cùng một promise cho mọi lần gọi; promise đã lỗi thì không thử lại được trong trang
  // này, nên lối thoát là tải lại trang.
  useEffect(() => {
    let active = true;
    const pending = loader.init();
    pending.catch((error: { type?: string }) => {
      if (active && error?.type !== "cancelation") setLoadFailed(true);
    });
    return () => {
      active = false;
      pending.cancel();
    };
  }, []);
  const filename =
    (
      {
        python: "solution.py",
        python3: "solution.py",
        cpp: "solution.cpp",
        "c++": "solution.cpp",
        javascript: "solution.js",
        java: "Main.java",
        go: "main.go",
        c: "solution.c",
      } as Record<string, string>
    )[language] ?? "solution.txt";
  return (
    <div className="monaco-workbench" data-dark={dark}>
      <div className="monaco-filebar">
        <span className="monaco-filename">
          <Code2 className="h-3.5 w-3.5" />
          {filename}
        </span>
        {hints.length > 0 && (
          <span className="monaco-shortcut-hint" aria-label="Phím tắt">
            {hints.join(" · ")}
          </span>
        )}
        <span className="monaco-save-state">
          <Check className="h-3 w-3" />
          {readOnly ? "Chỉ đọc" : "Tự lưu bản nháp"}
        </span>
        <Select value={theme} onValueChange={(next) => chooseTheme(next as CodeEditorTheme)}>
          <SelectTrigger aria-label="Giao diện trình soạn code">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CODE_EDITOR_THEMES.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {loadFailed ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 p-6 text-sm"
          style={{ minHeight: height }}
        >
          <p className="flex items-center gap-2 font-medium text-red-700 dark:text-red-300">
            <AlertTriangle className="h-4 w-4" />
            Không tải được trình soạn thảo code.
          </p>
          <p className="text-muted-foreground">
            Kiểm tra kết nối mạng rồi tải lại trang. Bản nháp đã lưu trên trình duyệt vẫn được giữ.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
            Tải lại trang
          </Button>
        </div>
      ) : (
        <Editor
          height={height}
          path={modelPath}
          language={language === "python3" ? "python" : language === "c++" ? "cpp" : language}
          value={value}
          onChange={(next) => onChange(next ?? "")}
          theme={theme}
          onMount={handleMount}
          loading={
            <p role="status" className="p-6 text-sm text-gray-300">
              Đang tải Monaco…
            </p>
          }
          options={{
            ariaLabel: label,
            readOnly,
            automaticLayout: true,
            accessibilitySupport: "on",
            editContext: false,
            fontFamily: "'SFMono-Regular', Menlo, Monaco, Consolas, monospace",
            fontSize: 14,
            lineHeight: 23,
            tabSize: 4,
            insertSpaces: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            // Xuống dòng theo bề rộng khung: ở 390px dòng dài bị cuộn ngang, mất phần đầu dòng (QA4 S18).
            wordWrap: "on",
            wrappingIndent: "indent",
            padding: { top: 22, bottom: 20 },
            lineNumbersMinChars: 4,
            glyphMargin: false,
            renderLineHighlight: "line",
            roundedSelection: false,
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            bracketPairColorization: { enabled: true },
            smoothScrolling: true,
            scrollbar: { verticalScrollbarSize: 7, horizontalScrollbarSize: 7 },
            fixedOverflowWidgets: true,
          }}
        />
      )}
    </div>
  );
}
