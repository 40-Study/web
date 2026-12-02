/**
 * Review 29/11 #9: phần mới thêm dùng nền/chữ sáng (`bg-gray-50 text-gray-600`, `bg-amber-50 text-amber-800`, gradient
 * `from-white`) mà thiếu biến thể `dark:`, ra khối sáng trên nền tối. jsdom không áp CSS nên chốt bằng quét mã nguồn
 * các file đã sửa: chuỗi class nào có nền màu nhạt `-50` thì phải có `dark:bg-`, chữ đỏ `-700` phải có `dark:text-`,
 * và không còn gradient `from-white` (dùng `from-background` theo theme).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const COMPONENTS = join(__dirname, "..");
// `only`: file còn nợ dark mode cũ ngoài phạm vi review; chỉ quét chuỗi class của khối mới thêm.
const FILES: [string, RegExp?][] = [
  ["course/parent-buy-for-child-panel.tsx"],
  ["parent/parent-buy-for-child-dialog.tsx"],
  ["parent/child-class-pick-field.tsx"],
  ["parent/child-order-pay-launcher.tsx"],
  ["settings/account-settings.tsx", /text-amber-800/],
  ["player/player-tabs.tsx", /bg-gradient-to-l/],
  ["parent/child-attendance-tab.tsx"],
  ["parent/child-section-error.tsx"],
];

/** Mọi chuỗi trong dấu nháy kép có vẻ là danh sách class Tailwind (có ít nhất một token dạng `x-y`). */
function classStrings(source: string): string[] {
  return [...source.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]).filter((s) => /\b[a-z]+-[a-z0-9]/.test(s));
}

function missingDarkVariants(source: string, only?: RegExp): string[] {
  return classStrings(source).filter((cls) => {
    if (only && !only.test(cls)) return false;
    const tokens = cls.split(/\s+/);
    const lightBg = tokens.some((t) => /^bg-(gray|amber|green|yellow|red|blue|primary)-50$/.test(t));
    const redText = tokens.some((t) => /^text-red-700$/.test(t));
    const hasDarkBg = tokens.some((t) => t.startsWith("dark:bg-"));
    const hasDarkText = tokens.some((t) => t.startsWith("dark:text-"));
    return (lightBg && !hasDarkBg) || (redText && !hasDarkText) || tokens.includes("from-white");
  });
}

describe("biến thể dark: cho các khối mới (review 29/11 #9)", () => {
  it.each(FILES)("%s: nền/chữ sáng đều có cặp dark:", (rel, only) => {
    const source = readFileSync(join(COMPONENTS, rel), "utf8");
    if (only) expect(classStrings(source).some((cls) => only.test(cls))).toBe(true);
    expect(missingDarkVariants(source, only)).toEqual([]);
  });

  it("bộ quét bắt đúng vi phạm (không xanh vì quét sai)", () => {
    expect(missingDarkVariants('<p className="rounded-lg bg-amber-50 text-amber-800">x</p>')).toHaveLength(1);
    expect(missingDarkVariants('<p className="text-sm text-red-700">x</p>')).toHaveLength(1);
    expect(missingDarkVariants('<div className="bg-gradient-to-l from-white to-transparent" />')).toHaveLength(1);
    expect(missingDarkVariants('<p className="bg-amber-50 dark:bg-amber-950/40 text-red-700 dark:text-red-300">x</p>')).toEqual([]);
  });
});
