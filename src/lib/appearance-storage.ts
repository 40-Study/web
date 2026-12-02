/**
 * Appearance preferences storage — persists theme, font size, and language to localStorage
 */

/** Key localStorage lưu theme đã chọn — export để dùng lại trong script chống FOUC (layout.tsx). */
export const THEME_STORAGE_KEY = "app_theme";

/** Key localStorage lưu cỡ chữ (%) — dùng lại trong script chống FOUC (layout.tsx). */
export const FONT_SIZE_STORAGE_KEY = "app_font_size";

/** Thang cỡ chữ của thanh trượt Cài đặt > Giao diện (% của cỡ chữ gốc 16px). */
export const FONT_SIZE_MIN = 80;
export const FONT_SIZE_MAX = 150;
export const FONT_SIZE_DEFAULT = 100;

/** Media query của hệ điều hành cho chế độ tối. "system" đi theo query này. */
export const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";

const KEYS = {
  theme: THEME_STORAGE_KEY,
  fontSize: FONT_SIZE_STORAGE_KEY,
  language: "app_language",
} as const;

function safeGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(key);
}

/**
 * Quy tắc duy nhất quyết định có bật dark hay không. Mặc định là "light" (chưa lưu gì = sáng);
 * chỉ bật tối khi người dùng chọn "dark" hoặc chọn "system" và OS đang tối.
 * Script chống FOUC (THEME_INIT_SCRIPT) chép lại đúng quy tắc này — sửa ở đây thì sửa cả ở đó.
 */
export function isDarkTheme(theme: string | null, systemPrefersDark: boolean): boolean {
  if (theme === "dark") return true;
  if (theme === "system") return systemPrefersDark;
  return false;
}

/**
 * Áp cỡ chữ (%) lên `<html>`: mọi kích thước rem của Tailwind co giãn theo. Giá trị ngoài thang bị kẹp lại;
 * 100% gỡ style inline để trở về cỡ mặc định của trình duyệt/CSS.
 */
export function applyFontSize(percent: number): void {
  if (typeof document === "undefined") return;
  const clamped = Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, percent));
  document.documentElement.style.fontSize = clamped === FONT_SIZE_DEFAULT ? "" : `${clamped}%`;
}

/**
 * Script chạy TRƯỚC hydrate (layout.tsx) để cỡ chữ đã lưu có hiệu lực ngay khung hình đầu, không nháy.
 * Cùng quy tắc với `getFontSize` + `applyFontSize` của ThemeProvider: đọc bằng `Number()`, giá trị
 * hỏng/0 → mặc định (bỏ qua), giá trị ngoài thang bị kẹp vào [MIN, MAX], nên không bị nhảy sau hydrate.
 */
export function fontSizeBootScript(): string {
  return `var f=Number(localStorage.getItem(${JSON.stringify(FONT_SIZE_STORAGE_KEY)}));if(f){f=Math.min(${FONT_SIZE_MAX},Math.max(${FONT_SIZE_MIN},f));if(f!==${FONT_SIZE_DEFAULT}){document.documentElement.style.fontSize=f+"%";}}`;
}

export function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(DARK_SCHEME_QUERY).matches;
}

/**
 * Gắn/gỡ class `.dark` trên thẻ `<html>` theo theme đã chọn (light | dark | system).
 * "system" theo prefers-color-scheme của hệ điều hành; ThemeProvider lắng nghe khi OS đổi.
 * `color-scheme` để thanh cuộn, ô nhập gốc của trình duyệt cũng đổi theo.
 */
export function applyTheme(theme: string | null): void {
  if (typeof document === "undefined") return;
  const dark = isDarkTheme(theme, systemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

/**
 * Script chạy TRƯỚC khi React hydrate (layout.tsx) để không nháy màn sáng khi đang ở chế độ tối.
 * Phải cùng quy tắc với isDarkTheme ở trên.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY
)});var d=t==="dark"||(t==="system"&&!!window.matchMedia&&window.matchMedia(${JSON.stringify(
  DARK_SCHEME_QUERY
)}).matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export const appearanceStorage = {
  getTheme: (): string => safeGet(KEYS.theme) ?? "light",
  setTheme: (t: string): void => {
    localStorage.setItem(KEYS.theme, t);
    applyTheme(t);
  },

  getFontSize: (): number => Number(safeGet(KEYS.fontSize)) || FONT_SIZE_DEFAULT,
  setFontSize: (s: number): void => {
    localStorage.setItem(KEYS.fontSize, String(s));
    applyFontSize(s);
  },

  getLanguage: (): string => safeGet(KEYS.language) ?? "vi",
  setLanguage: (l: string): void => localStorage.setItem(KEYS.language, l),
};
