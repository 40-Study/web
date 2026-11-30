/**
 * Chọn lớp (contract class-selection, Web mục 5): chữ đạt >= 4.5:1 trên nền SÁNG. jsdom không tính được tương phản nên test này ĐỌC
 * chính các file chọn lớp: gom mọi token `text-*` / `bg-*` Tailwind mà file thực sự dùng, đổi sang hex theo `tailwindcss/colors` +
 * `tailwind.config.ts` (primary), rồi tính tỉ lệ:
 *  - dòng có cả chữ lẫn nền: kiểm đúng cặp đó;
 *  - dòng chỉ có chữ: chữ nằm trên nền kế thừa, kiểm với trắng và gray-50 (hai nền sáng của trang/thẻ).
 * Một file đổi sang `text-gray-400`, `text-neutral-300`... hoặc một token chưa có trong bảng màu thì test ĐỎ. Token lạ cũng đỏ
 * (không đoán), để người sửa thêm nó vào kiểm tra thay vì lọt qua.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import colors from "tailwindcss/colors";
import { describe, expect, it } from "vitest";
import tailwindConfig from "../../../../tailwind.config";

const SRC = join(__dirname, "../../..");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");

const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrastRatio = (fg: string, bg: string) => {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

const customPalettes = (tailwindConfig.theme?.extend?.colors ?? {}) as Record<string, unknown>;

/** `gray-600` -> "#4b5563"; `undefined` khi token không có trong bảng màu (test báo lỗi, không đoán). */
function resolveHex(family: string, shade: string): string | undefined {
  const fromConfig = customPalettes[family];
  const palette = (fromConfig && typeof fromConfig === "object" ? fromConfig : (colors as unknown as Record<string, unknown>)[family]) as
    | Record<string, string>
    | undefined;
  const value = palette?.[shade];
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
}

const WHITE = "#ffffff";
const GRAY_50 = resolveHex("gray", "50") as string;
const INHERITED_BACKGROUNDS = [WHITE, GRAY_50];

const FILES = [
  "components/course/class-picker/class-card.tsx",
  "components/course/class-picker/course-class-section.tsx",
  "components/course/class-picker/class-pick-reason.tsx",
  "components/cart/cart-item-class-picker.tsx",
  "components/checkout/checkout-item-class.tsx",
];

/**
 * File dùng chung với phần không thuộc chọn lớp (thẻ khoá học có chữ trang trí trên nền gradient tối): chỉ quét vùng nhãn lớp,
 * từ dòng đầu tiên nhắc `classLabel` tới hết khối JSX của nó (dòng `</p>` thứ hai sau đó).
 */
const SHARED_FILE_REGION: Record<string, (lines: string[]) => [number, number]> = {
  "components/student/enrolled-course-card.tsx": (lines) => {
    const start = lines.findIndex((l) => l.includes("classLabel?.kind"));
    const second = lines.findIndex((l, i) => i > start && l.includes("classLabel?.kind"));
    const end = lines.findIndex((l, i) => i > second && l.trim() === ")}");
    return [start, end];
  },
};
const SCANNED_FILES = [...FILES, ...Object.keys(SHARED_FILE_REGION)];

// (?<![\w/-]) loại `border-text-...` và `w-text...`; tiền tố biến thể (hover:, peer-checked:) được giữ để biết `dark:` mà bỏ qua.
const TOKEN = /(?<![\w/-])((?:[a-z0-9-]+:)*)(text|bg)-(?:([a-z]+)-(\d{2,3})|(white|black))(\/\d+)?(?![\w-])/g;

interface Tokens {
  text: { raw: string; hex?: string }[];
  bg: { raw: string; hex?: string }[];
}

function tokensOfLine(line: string): Tokens {
  const out: Tokens = { text: [], bg: [] };
  for (const match of line.matchAll(TOKEN)) {
    const [raw, variants, kind, family, shade, plain, alpha] = match;
    if (variants.split(":").includes("dark")) continue; // giao diện tối kiểm riêng
    const token = raw.slice(variants.length);
    const hex = alpha ? undefined : plain ? (plain === "white" ? WHITE : "#000000") : resolveHex(family, shade);
    (kind === "text" ? out.text : out.bg).push({ raw: token, hex });
  }
  return out;
}

/** Mọi vi phạm của một file: token không giải được, hoặc cặp chữ/nền dưới 4.5:1. */
function violationsOf(file: string): string[] {
  const problems: string[] = [];
  const lines = read(file).split("\n");
  const [from, to] = SHARED_FILE_REGION[file]?.(lines) ?? [0, lines.length - 1];
  expect(from, `${file}: không tìm thấy vùng nhãn lớp để quét`).toBeGreaterThanOrEqual(0);
  expect(to, `${file}: vùng nhãn lớp không có điểm kết thúc`).toBeGreaterThan(from);
  lines
    .map((line, index) => ({ line, index }))
    .filter(({ index }) => index >= from && index <= to)
    .forEach(({ line, index }) => {
      const { text, bg } = tokensOfLine(line);
      const where = `${file}:${index + 1}`;
      for (const token of [...text, ...bg]) {
        if (!token.hex) problems.push(`${where}: không tính được màu của "${token.raw}" (token lạ hoặc có độ trong suốt)`);
      }
      const backgrounds = bg.some((b) => b.hex) ? bg.flatMap((b) => (b.hex ? [b] : [])) : INHERITED_BACKGROUNDS.map((hex) => ({ raw: hex, hex }));
      for (const fg of text) {
        if (!fg.hex) continue;
        for (const back of backgrounds) {
          const ratio = contrastRatio(fg.hex, back.hex as string);
          if (ratio < 4.5) problems.push(`${where}: ${fg.raw} trên ${back.raw} chỉ ${ratio.toFixed(2)}:1 (< 4.5:1)`);
        }
      }
    });
  return problems;
}

describe("chọn lớp: tương phản chữ trên nền sáng", () => {
  it.each(SCANNED_FILES)("%s: mọi cặp chữ/nền đang dùng đạt 4.5:1", (file) => {
    expect(violationsOf(file)).toEqual([]);
  });

  it("tự kiểm: bắt được màu chữ nhạt và token lạ (nếu test này đỏ thì bộ kiểm tra trên không còn bắt được gì)", () => {
    expect(tokensOfLine('<p className="text-gray-400 bg-white">').text[0].hex).toBe(resolveHex("gray", "400"));
    expect(contrastRatio(resolveHex("gray", "400") as string, WHITE)).toBeLessThan(4.5);
    expect(contrastRatio(resolveHex("neutral", "400") as string, GRAY_50)).toBeLessThan(4.5);
    expect(tokensOfLine('className="text-brand-500"').text[0].hex).toBeUndefined();
    expect(tokensOfLine('className="dark:text-gray-400 text-gray-700"').text.map((t) => t.raw)).toEqual(["text-gray-700"]);
  });
});
