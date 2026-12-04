/**
 * Hiển thị câu trả lời AI dạng markdown tối giản và AN TOÀN: chỉ dựng React node từ chữ (không bao giờ
 * dangerouslySetInnerHTML), nên HTML/script trong câu trả lời hiện ra như chữ thường. Hỗ trợ đủ cho câu trả lời
 * học tập: khối code ``` (có tên ngôn ngữ), `code` inline, **đậm**, tiêu đề #, danh sách - / 1., đoạn văn.
 * package.json không có thư viện markdown và lane này không được thêm dependency.
 */
import { Fragment, type ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Block =
  | { kind: "code"; lang: string; text: string }
  | { kind: "heading"; text: string }
  | { kind: "hr" }
  | { kind: "blockquote"; lines: string[] }
  | { kind: "table"; headers: string[]; alignments: ("left" | "center" | "right")[]; rows: string[][] }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "paragraph"; text: string };

const FENCE = /^```\s*([\w+#.-]*)\s*$/;
const HR = /^\s*[-*_]{3,}\s*$/;
// `[^\n]*` thay cho `.*`: `.` của JS không khớp \r, U+2028, U+2029. Mọi nơi nhận diện tiêu đề dùng CHUNG regex này,
// để nhánh tiêu đề và điều kiện dừng của đoạn văn không bao giờ lệch nhau (lệch = vòng không tiến, treo tab).
const HEADING = /^#{1,6}\s+([^\n]*)$/;
const BULLET = /^\s*[-*]\s+([^\n]*)$/;
const ORDERED = /^\s*\d+[.)]\s+([^\n]*)$/;
const BLOCKQUOTE = /^\s*>\s?([^\n]*)$/;
const TABLE_SEP_CELL = /^:?-{3,}:?$/;

function splitTableRow(line: string): string[] {
  const trimmed = line.trim();
  const stripped = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  return stripped.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  if (!line.includes("|")) return false;
  const cells = splitTableRow(line);
  return cells.length >= 2 && cells.every((c) => TABLE_SEP_CELL.test(c));
}

function isTableStart(lines: string[], idx: number): boolean {
  if (idx + 1 >= lines.length) return false;
  const header = lines[idx];
  if (!header.includes("|")) return false;
  const headerCells = splitTableRow(header);
  if (headerCells.length < 2) return false;
  return isTableSeparator(lines[idx + 1]);
}

function parseTableAlignments(line: string): ("left" | "center" | "right")[] {
  return splitTableRow(line).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    return "left";
  });
}

const startsOtherBlock = (lines: string[], idx: number) => {
  const line = lines[idx];
  return (
    FENCE.test(line.trim()) ||
    HR.test(line) ||
    BULLET.test(line) ||
    ORDERED.test(line) ||
    HEADING.test(line) ||
    BLOCKQUOTE.test(line) ||
    isTableStart(lines, idx)
  );
};

export function parseBlocks(source: string): Block[] {
  // Chuẩn hoá mọi kiểu xuống dòng (CRLF, \r lẻ, U+2028, U+2029) về \n trước khi tách dòng.
  const lines = source.replace(/\r\n?|\u2028|\u2029/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = FENCE.exec(line.trim());
    if (fence) {
      const body: string[] = [];
      i += 1;
      // Khối code chưa đóng (đang stream dở) vẫn hiện như code tới hết chữ hiện có.
      while (i < lines.length && !FENCE.test(lines[i].trim())) body.push(lines[i++]);
      i += 1;
      blocks.push({ kind: "code", lang: fence[1], text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (HR.test(line)) {
      blocks.push({ kind: "hr" });
      i += 1;
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", text: heading[1] });
      i += 1;
      continue;
    }
    if (isTableStart(lines, i)) {
      const headers = splitTableRow(lines[i]);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ kind: "table", headers, alignments, rows });
      continue;
    }
    if (BLOCKQUOTE.test(line)) {
      const qLines: string[] = [];
      while (i < lines.length && BLOCKQUOTE.test(lines[i])) {
        qLines.push(BLOCKQUOTE.exec(lines[i++])![1]);
      }
      blocks.push({ kind: "blockquote", lines: qLines });
      continue;
    }
    const ordered = ORDERED.test(line);
    if (ordered || BULLET.test(line)) {
      const pattern = ordered ? ORDERED : BULLET;
      const items: string[] = [];
      while (i < lines.length && pattern.test(lines[i])) items.push(pattern.exec(lines[i++])![1]);
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !startsOtherBlock(lines, i)) para.push(lines[i++]);
    if (para.length === 0) {
      // Chốt an toàn: dòng không vào được nhánh nào ở trên thì vẫn hiện như chữ và LUÔN tiến i, không lặp vô hạn.
      para.push(lines[i++]);
    }
    blocks.push({ kind: "paragraph", text: para.join("\n") });
  }
  return blocks;
}

function renderInlineCodeOnly(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /`([^`\n]+)`/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    nodes.push(
      <code
        key={n++}
        className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.85em] font-normal text-foreground"
      >
        {match[1]}
      </code>
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** `code`, **đậm** (hỗ trợ `code` lồng bên trong), ~~gạch~~ và *nghiêng*; phần còn lại là chữ thuần (React tự escape). */
export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*(?!\s)[^*\n]+?(?<!\s)\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(
        <code
          key={n++}
          className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**")) {
      nodes.push(
        <strong key={n++} className="font-semibold text-foreground">
          {renderInlineCodeOnly(token.slice(2, -2))}
        </strong>
      );
    } else if (token.startsWith("~~")) {
      nodes.push(
        <del key={n++} className="text-muted-foreground line-through">
          {renderInlineCodeOnly(token.slice(2, -2))}
        </del>
      );
    } else {
      nodes.push(
        <em key={n++} className="italic">
          {renderInlineCodeOnly(token.slice(1, -1))}
        </em>
      );
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function AiMarkdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className ?? "space-y-3 break-words text-[15px] leading-[1.7] text-foreground"}>
      {parseBlocks(text).map((block, i) => {
        if (block.kind === "code")
          return (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              {block.lang && (
                <div className="flex items-center justify-between border-b border-border bg-muted/50 px-3.5 py-1.5 text-[11px] font-medium text-muted-foreground">
                  <span className="font-mono lowercase">{block.lang}</span>
                </div>
              )}
              <pre
                data-lang={block.lang || undefined}
                className="overflow-x-auto bg-card p-3.5 font-mono text-[13px] leading-6 text-foreground"
              >
                <code>{block.text}</code>
              </pre>
            </div>
          );
        if (block.kind === "hr") return <hr key={i} className="my-2 border-border" />;
        if (block.kind === "heading")
          return (
            <p key={i} className="pt-1 text-[15px] font-semibold text-foreground">
              {renderInline(block.text)}
            </p>
          );
        if (block.kind === "blockquote")
          return (
            <blockquote
              key={i}
              className="border-l-2 border-primary/50 bg-muted/40 py-1.5 pl-3 pr-2 text-[0.95em] text-muted-foreground"
            >
              {block.lines.map((line, j) => (
                <p key={j}>{renderInline(line)}</p>
              ))}
            </blockquote>
          );
        if (block.kind === "table")
          return (
            <div key={i} className="overflow-x-auto rounded-lg border border-border">
              <Table className="w-full border-collapse text-left text-[13px] leading-snug">
                <TableHeader>
                  <TableRow className="border-b border-border bg-muted/50">
                    {block.headers.map((header, h) => (
                      <TableHead
                        key={h}
                        style={{ textAlign: block.alignments[h] ?? "left" }}
                        className="px-2.5 py-2 font-semibold text-foreground"
                      >
                        {renderInline(header)}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-border/70">
                  {block.rows.map((row, r) => (
                    <TableRow key={r} className="hover:bg-muted/25">
                      {block.headers.map((_, c) => (
                        <TableCell
                          key={c}
                          style={{ textAlign: block.alignments[c] ?? "left" }}
                          className="px-2.5 py-1.5 align-top text-foreground"
                        >
                          {renderInline(row[c] ?? "")}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          );
        if (block.kind === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List key={i} className={block.ordered ? "list-decimal space-y-1.5 pl-5" : "list-disc space-y-1.5 pl-5"}>
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </List>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {block.text.split("\n").map((line, j) => (
              <Fragment key={j}>
                {j > 0 && "\n"}
                {renderInline(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
