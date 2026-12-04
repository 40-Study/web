#!/usr/bin/env node
/**
 * Kiểm tra "chỉ dùng primitive của @/components/ui" bằng AST (TypeScript). Liệt kê mọi chỗ ngoài src/components/ui
 * (bỏ *.test.tsx) tự dựng thứ mà shadcn/ui đã có:
 *
 *   raw-button/select/textarea/input/dialog/label/table  thẻ HTML thô (input type=hidden bỏ qua; type=file chỉ bỏ qua
 *                                                          khi ẩn bằng hidden/sr-only để Button/label bao ngoài)
 *   hand-rolled-overlay   `fixed` + `inset-0` (modal, drawer, backdrop tự viết) hoặc role=dialog/alertdialog/aria-modal
 *   hand-rolled-menu      role=menu|menuitem|listbox|option|combobox hoặc aria-haspopup
 *   hand-rolled-tooltip   role=tooltip
 *   hand-rolled-tabs      role=tablist|tab|tabpanel
 *   hand-rolled-toggle    role=switch|checkbox|radio|slider|progressbar|separator
 *   button-look           <a>/<Link>/<div>/<span>/<label> có class dựng giao diện nút (nền hoặc viền + rounded + px + py + hover)
 *   chip-badge            <span>/<div>/<p> có class dựng huy hiệu (rounded + px + text-xs + nền hoặc viền, không hover)
 *   role-button           role="button" trên phần tử không phải nút
 *   dom-created-control   createElement("button"|"input"|"select"|"textarea"|...) (document/React, cả tệp .ts) — điều khiển dựng
 *                         ngoài JSX (vd. <input type=file> tạm để mở hộp chọn tệp: ghi ui-primitives-ignore kèm lý do)
 *   raw-html-string       chuỗi/template chứa thẻ <button|select|textarea|input|label|table|dialog (HTML dựng bằng chuỗi)
 *
 * Ngoại lệ có lý do: dòng liền trước đặt comment `ui-primitives-ignore: <lý do>` (dạng // hoặc comment JSX đều được).
 *
 * Dùng:  node scripts/check-ui-primitives.mjs            bảng đếm theo thư mục + thoát 1 nếu còn vi phạm
 *        node scripts/check-ui-primitives.mjs --files    thêm danh sách tệp:dòng theo từng loại
 *        node scripts/check-ui-primitives.mjs --json out.json
 *        node scripts/check-ui-primitives.mjs --report   không đổi exit code (chỉ báo cáo)
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const ts = require("typescript");

const args = process.argv.slice(2);
const showFiles = args.includes("--files");
const reportOnly = args.includes("--report");
const jsonOut = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;

const RAW_TAGS = {
  button: "raw-button",
  select: "raw-select",
  textarea: "raw-textarea",
  input: "raw-input",
  dialog: "raw-dialog",
  label: "raw-label",
  table: "raw-table",
};
const CATEGORIES = [
  "raw-button", "raw-input", "raw-select", "raw-textarea", "raw-dialog", "raw-label", "raw-table",
  "hand-rolled-overlay", "hand-rolled-menu", "hand-rolled-tooltip", "hand-rolled-tabs", "hand-rolled-toggle",
  "button-look", "chip-badge", "role-button", "dom-created-control", "raw-html-string",
];
const RAW_HTML_RE = /<(button|select|textarea|input|label|table|dialog)[\s>/]/i;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

/** Gom mọi chuỗi chữ trong biểu thức className: "…", `…`, cn(...), điều kiện && / ?: . */
function classText(expr) {
  if (!expr) return "";
  let text = "";
  const visit = (n) => {
    if (ts.isStringLiteralLike(n)) text += ` ${n.text}`;
    else if (ts.isTemplateExpression(n)) {
      text += ` ${n.head.text}`;
      n.templateSpans.forEach((s) => { text += ` ${s.literal.text}`; visit(s.expression); });
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(expr);
  return text;
}

function attrMap(opening) {
  const map = {};
  for (const prop of opening.attributes.properties) {
    if (!ts.isJsxAttribute(prop)) continue;
    const name = prop.name.getText();
    const init = prop.initializer;
    if (!init) map[name] = { text: "true", expr: null };
    else if (ts.isStringLiteral(init)) map[name] = { text: init.text, expr: init };
    else if (ts.isJsxExpression(init) && init.expression) map[name] = { text: classText(init.expression) || init.expression.getText(), expr: init.expression };
  }
  return map;
}

const has = (cls, re) => re.test(cls);
const hasBg = (c) => has(c, /(^|\s)(bg-(?!transparent|none)[\w[\]/#.-]+|border-(?!0\b|b\b|t\b|l\b|r\b|x\b|y\b|none|transparent)[\w[\]/#.-]+|border(\s|$))/);
const ROUNDED = /(^|\s)rounded(-[\w[\]./]+)?(\s|$)/;
const PX = /(^|\s)p[xl]-[\w.[\]]+/;
const PY = /(^|\s)p[yt]-[\w.[\]]+|(^|\s)h-\d+/;

function classify(tag, attrs) {
  const found = [];
  const role = attrs.role?.text ?? "";
  const cls = attrs.className ? attrs.className.text : "";
  const lower = tag.toLowerCase();

  if (RAW_TAGS[tag]) {
    if (tag === "input") {
      const type = attrs.type?.text ?? "text";
      if (type === "hidden") return found;
      if (type === "file" && /(^|\s)(hidden|sr-only)(\s|$)/.test(cls)) return found;
    }
    found.push(RAW_TAGS[tag]);
  }
  if (/(^|\s)fixed(\s|$)/.test(cls) && /(^|\s)inset-0(\s|$)/.test(cls)) found.push("hand-rolled-overlay");
  else if (/\b(dialog|alertdialog)\b/.test(role) || attrs["aria-modal"]) found.push("hand-rolled-overlay");
  if (/\b(menu|menuitem|menuitemcheckbox|menuitemradio|listbox|option|combobox)\b/.test(role) || attrs["aria-haspopup"]) found.push("hand-rolled-menu");
  if (/\btooltip\b/.test(role)) found.push("hand-rolled-tooltip");
  if (/\b(tablist|tab|tabpanel)\b/.test(role)) found.push("hand-rolled-tabs");
  if (/\b(switch|checkbox|radio|slider|progressbar|separator)\b/.test(role)) found.push("hand-rolled-toggle");
  if (/\bbutton\b/.test(role) && !["button", "Button"].includes(tag)) found.push("role-button");

  if (found.length === 0 && cls) {
    const interactive = /hover:|cursor-pointer|active:/.test(cls);
    if (["a", "Link", "div", "span", "label", "li"].includes(tag) && hasBg(cls) && ROUNDED.test(cls) && PX.test(cls) && PY.test(cls) && interactive) {
      found.push("button-look");
    } else if (["span", "div", "p", "li"].includes(tag) && hasBg(cls) && ROUNDED.test(cls) && PX.test(cls) && /(^|\s)text-(xs|\[1[0-3]px\])/.test(cls) && !interactive) {
      found.push("chip-badge");
    }
  }
  return [...new Set(found)];
}

function group(rel) {
  const parts = rel.split("/").slice(1); // bỏ "src"
  if (parts[0] === "app") return parts.length > 2 ? `app/${parts[1]}` : "app";
  if (parts[0] === "components") return parts.length > 2 ? `components/${parts[1]}` : "components";
  return parts[0];
}

const offenders = []; // { cat, file, line, tag }
const uiDir = path.join(root, "src/components/ui") + path.sep;
for (const file of walk(path.join(root, "src"))) {
  if (file.startsWith(uiDir)) continue;
  const rel = path.relative(root, file).split(path.sep).join("/");
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split("\n");
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const report = (node, cat, tag) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart()).line;
    const prev = lines.slice(Math.max(0, line - 2), line + 1).join("\n");
    if (!/ui-primitives-ignore:\s*\S/.test(prev)) offenders.push({ cat, file: rel, line: line + 1, tag });
  };
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : "";
      const first = node.arguments[0];
      if (name === "createElement" && first && ts.isStringLiteralLike(first) && RAW_TAGS[first.text]) report(node, "dom-created-control", first.text);
    }
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && RAW_HTML_RE.test(node.text)) {
      report(node, "raw-html-string", RAW_HTML_RE.exec(node.text)[1]);
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText();
      const attrs = attrMap(node);
      const cats = classify(tag, attrs);
      if (cats.length) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart()).line;
        const prev = lines.slice(Math.max(0, line - 2), line).join("\n");
        if (!/ui-primitives-ignore:\s*\S/.test(prev)) {
          for (const cat of cats) offenders.push({ cat, file: rel, line: line + 1, tag });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const byDir = {};
const totals = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
const filesPerDir = {};
for (const o of offenders) {
  const g = group(o.file);
  byDir[g] ??= Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  byDir[g][o.cat]++;
  totals[o.cat]++;
  (filesPerDir[g] ??= new Set()).add(o.file);
}
const dirTotal = (d) => Object.values(byDir[d]).reduce((a, b) => a + b, 0);
const dirs = Object.keys(byDir).sort((a, b) => dirTotal(b) - dirTotal(a) || a.localeCompare(b));

const short = (c) => c.replace("hand-rolled-", "hr-").replace("raw-", "raw-");
console.log(["dir", "files", ...CATEGORIES.map(short), "total"].join(" | "));
for (const d of dirs) {
  console.log([d, filesPerDir[d].size, ...CATEGORIES.map((c) => byDir[d][c]), dirTotal(d)].join(" | "));
}
const grand = offenders.length;
console.log(["TOTAL", new Set(offenders.map((o) => o.file)).size, ...CATEGORIES.map((c) => totals[c]), grand].join(" | "));

if (showFiles) {
  console.log("");
  for (const cat of CATEGORIES) {
    const list = offenders.filter((o) => o.cat === cat);
    if (!list.length) continue;
    console.log(`## ${cat} (${list.length})`);
    for (const o of list) console.log(`${o.file}:${o.line} <${o.tag}>`);
  }
}
if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify({ totals, byDir, offenders }, null, 1));
}
console.log(grand === 0 ? "\nOK: 0 offenders" : `\n${grand} offenders. Dùng primitive trong @/components/ui (docs/ui-components.md) hoặc ghi // ui-primitives-ignore: <lý do>.`);
process.exit(grand === 0 || reportOnly ? 0 : 1);
