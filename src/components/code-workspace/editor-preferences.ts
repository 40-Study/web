/**
 * Tuỳ chọn trình soạn code trong bài học (G11): theme Monaco và bố cục chia màn hình, nhớ trên trình duyệt.
 * Dùng chung cho mọi bài code nên khoá không theo bài; người học chọn một lần là giữ.
 */

export type CodeEditorTheme = "light" | "vs-dark" | "hc-black";
export type CodeWorkspaceLayout = "problem-code" | "code-output" | "stacked";

export const CODE_EDITOR_THEMES: ReadonlyArray<{ id: CodeEditorTheme; label: string }> = [
  { id: "light", label: "Sáng" },
  { id: "vs-dark", label: "Tối" },
  { id: "hc-black", label: "Tương phản cao" },
];

export const CODE_WORKSPACE_LAYOUTS: ReadonlyArray<{ id: CodeWorkspaceLayout; label: string }> = [
  { id: "problem-code", label: "Đề | Code" },
  { id: "code-output", label: "Code | Kết quả" },
  { id: "stacked", label: "Xếp dọc" },
];

export const THEME_STORAGE_KEY = "fortex:code-editor-theme";
export const LAYOUT_STORAGE_KEY = "fortex:code-workspace-layout";

function read<T extends string>(key: string, allowed: ReadonlyArray<{ id: T }>): T | null {
  try {
    const value = window.localStorage.getItem(key);
    return allowed.some((o) => o.id === value) ? (value as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* localStorage bị chặn: tuỳ chọn chỉ giữ trong phiên */
  }
}

/** Chưa chọn lần nào: theo chế độ tối của trang (class `dark` trên <html>). */
export function readEditorTheme(): CodeEditorTheme {
  const saved = read(THEME_STORAGE_KEY, CODE_EDITOR_THEMES);
  if (saved) return saved;
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "vs-dark" : "light";
}

export const writeEditorTheme = (theme: CodeEditorTheme) => write(THEME_STORAGE_KEY, theme);

export function readWorkspaceLayout(): CodeWorkspaceLayout {
  return read(LAYOUT_STORAGE_KEY, CODE_WORKSPACE_LAYOUTS) ?? "problem-code";
}

export const writeWorkspaceLayout = (layout: CodeWorkspaceLayout) => write(LAYOUT_STORAGE_KEY, layout);
