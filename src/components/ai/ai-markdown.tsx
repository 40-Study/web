/**
 * Hiển thị câu trả lời AI dạng markdown tối giản và AN TOÀN: chỉ dựng React node từ chữ (không bao giờ
 * dangerouslySetInnerHTML), nên HTML/script trong câu trả lời hiện ra như chữ thường. Hỗ trợ đủ cho câu trả lời
 * học tập: khối code ``` (có tên ngôn ngữ), `code` inline, **đậm**, tiêu đề #, danh sách - / 1., đoạn văn.
 * package.json không có thư viện markdown và lane này không được thêm dependency.
 */
import { Fragment, type ReactNode } from "react";

type Block =
  | { kind: "code"; lang: string; text: string }
  | { kind: "heading"; text: string }
  | { kind: "hr" }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "paragraph"; text: string };

const FENCE = /^```\s*([\w+#.-]*)\s*$/;
const HR = /^\s*[-*_]{3,}\s*$/;
// `[^\n]*` thay cho `.*`: `.` của JS không khớp \r, U+2028, U+2029. Mọi nơi nhận diện tiêu đề dùng CHUNG regex này,
// để nhánh tiêu đề và điều kiện dừng của đoạn văn không bao giờ lệch nhau (lệch = vòng không tiến, treo tab).
const HEADING = /^#{1,6}\s+([^\n]*)$/;
const BULLET = /^\s*[-*]\s+([^\n]*)$/;
const ORDERED = /^\s*\d+[.)]\s+([^\n]*)$/;

const startsOtherBlock = (line: string) =>
  FENCE.test(line.trim()) || HR.test(line) || BULLET.test(line) || ORDERED.test(line) || HEADING.test(line);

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
    const ordered = ORDERED.test(line);
    if (ordered || BULLET.test(line)) {
      const pattern = ordered ? ORDERED : BULLET;
      const items: string[] = [];
      while (i < lines.length && pattern.test(lines[i])) items.push(pattern.exec(lines[i++])![1]);
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !startsOtherBlock(lines[i])) para.push(lines[i++]);
    if (para.length === 0) {
      // Chốt an toàn: dòng không vào được nhánh nào ở trên thì vẫn hiện như chữ và LUÔN tiến i, không lặp vô hạn.
      para.push(lines[i++]);
    }
    blocks.push({ kind: "paragraph", text: para.join("\n") });
  }
  return blocks;
}

/** `code` và **đậm** trong một dòng; phần còn lại là chữ thuần (React tự escape). */
export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    nodes.push(
      token.startsWith("`") ? (
        <code
          key={n++}
          className="rounded-md border border-gray-200/80 bg-gray-100/90 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>
      ) : (
        <strong key={n++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>
      )
    );
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function AiMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-3 break-words text-[15px] leading-[1.7] text-foreground">
      {parseBlocks(text).map((block, i) => {
        if (block.kind === "code")
          return (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              {block.lang && (
                <div className="flex items-center justify-between border-b border-border bg-gray-50/80 px-3.5 py-1.5 text-[11px] font-medium text-muted-foreground">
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
        if (block.kind === "hr") return <hr key={i} className="my-2 border-gray-200/90" />;
        if (block.kind === "heading")
          return (
            <p key={i} className="pt-1 text-[15px] font-semibold text-foreground">
              {renderInline(block.text)}
            </p>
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
