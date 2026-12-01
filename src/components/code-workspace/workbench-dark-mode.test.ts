/**
 * Khung đề bài và khung soạn code (bài học, cuộc thi) phải đổi màu theo dark mode: trước đây nền
 * `white` cố định cộng chữ sáng của dark mode làm nhãn "Ngôn ngữ", dropdown và nút gần như vô hình.
 * Khung Monaco (.monaco-workbench) có theme riêng do người học chọn nên không thuộc phạm vi này.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = fs.readFileSync(path.resolve(__dirname, "workbench.css"), "utf8");

/** Các khối CSS (selector -> thân) ngoài phần của Monaco. */
function rules(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
    if (!selector || selector.includes("monaco-") || selector.startsWith("@")) continue;
    out.push([selector, m[2]]);
  }
  return out;
}

/** Màu nhấn nền sáng (xanh lá/đỏ nhạt) được giữ ở chế độ sáng vì đã có khối `:is(.dark)` riêng. */
const ACCENT_TINTS = new Set(["#edf9f2", "#d1efdc", "#ecf8f1", "#eaf8f0", "#eaf8ef", "#effaf4", "#f0faf4", "#d9eee2", "#fff1f0"]);

/** Màu xám/trắng: ba kênh RGB gần bằng nhau. Không đổi theo theme nên không được dùng cho nền, viền, chữ. */
function isNeutral(value: string): boolean {
  if (/\bwhite\b/.test(value)) return true;
  return [...value.matchAll(/#([0-9a-f]{6})\b/gi)].some(([hex, digits]) => {
    if (ACCENT_TINTS.has(hex.toLowerCase())) return false;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16));
    return Math.max(r, g, b) - Math.min(r, g, b) <= 40;
  });
}

describe("workbench.css theo dark mode", () => {
  it("khung đề và khung code dùng token theme cho nền, viền và chữ", () => {
    const panels = rules().find(([sel]) => sel.includes(".code-problem-panel"));
    expect(panels?.[1]).toContain("hsl(var(--card))");
    expect(panels?.[1]).toContain("hsl(var(--border))");
  });

  it("không còn nền trắng/xám, viền xám hay chữ xám cố định ở các khung", () => {
    const offenders = rules()
      .filter(([sel]) => !sel.startsWith(":is(.dark)"))
      .flatMap(([sel, body]) =>
        body
          .split(";")
          .map((decl) => decl.trim())
          // Chữ trắng trên nút "Nộp bài" xanh đậm giữ nguyên ở cả hai chế độ.
          .filter((decl) => !(sel === ".code-submit-button" && decl.startsWith("color")))
          .filter((decl) => /^(background|border[\w-]*|color)\s*:/.test(decl) && isNeutral(decl.split(":")[1]))
          .map((decl) => `${sel}: ${decl}`)
      );
    expect(offenders).toEqual([]);
  });

  it("có khối dark cho các màu nhấn nền sáng và banner chạy thử trung tính", () => {
    for (const selector of [
      ":is(.dark) .judge-result-banner[data-passed=\"true\"]",
      ":is(.dark) .judge-result-banner[data-passed=\"false\"]",
      ":is(.dark) .code-contest-timer",
      ".judge-result-banner[data-passed=\"neutral\"]",
    ]) {
      expect(css).toContain(selector);
    }
  });
});
