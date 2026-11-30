/**
 * Chọn lớp (contract class-selection, Web mục 5): chữ đạt >= 4.5:1 trên nền SÁNG. jsdom không tính được tương phản nên chốt như
 * `qa10-contrast-guard.test.ts`: (1) mỗi cặp chữ/nền Tailwind dùng ở các file chọn lớp được tính thật từ hex; (2) các file đó không
 * dùng lại màu chữ nhạt đã biết là trượt AA trên nền trắng.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../../..");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");

const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (fg: string, bg: string) => {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

// Hex theo tailwind.config.ts (primary) và bảng màu mặc định Tailwind 3.
const PAIRS: [string, string, string][] = [
  ["gray-600 trên trắng (chữ thân thẻ lớp)", "#4b5563", "#ffffff"],
  ["gray-600 trên gray-50 (thẻ lớp đầy)", "#4b5563", "#f9fafb"],
  ["gray-700 trên gray-100 (nhãn 'Không giới hạn')", "#374151", "#f3f4f6"],
  ["green-800 trên green-100 (còn chỗ)", "#166534", "#dcfce7"],
  ["red-800 trên red-100 (đã đủ chỗ)", "#991b1b", "#fee2e2"],
  ["primary-800 trên primary-100 (Lớp của bạn)", "#1e40af", "#dbeafe"],
  ["primary-900 trên primary-50 (khung lớp của bạn)", "#1e3a8a", "#eff6ff"],
  ["amber-900 trên amber-50 (lý do khoá nút, cảnh báo)", "#78350f", "#fffbeb"],
  ["amber-900 trên amber-100 (Chờ xếp lớp)", "#78350f", "#fef3c7"],
  ["red-600 trên trắng (dấu * bắt buộc)", "#dc2626", "#ffffff"],
];

const FILES = [
  "components/course/class-picker/class-card.tsx",
  "components/course/class-picker/course-class-section.tsx",
  "components/course/class-picker/class-pick-reason.tsx",
  "components/cart/cart-item-class-picker.tsx",
  "components/checkout/checkout-item-class.tsx",
];

describe("chọn lớp: tương phản chữ", () => {
  it.each(PAIRS)("%s đạt 4.5:1", (_name, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("các file chọn lớp không dùng màu chữ nhạt (gray-300/400, amber/green/red 300-600 trừ dấu *) trên nền sáng", () => {
    const offenders = FILES.flatMap((file) =>
      read(file)
        .split("\n")
        .filter((line) => /(?<![\w-])text-(gray-[34]00|amber-[3-6]00|green-[3-6]00|orange-[3-6]00)(?![\w-])/.test(line))
        .map((line) => `${file}: ${line.trim()}`)
    );
    expect(offenders).toEqual([]);
  });
});
