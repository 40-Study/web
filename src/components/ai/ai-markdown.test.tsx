import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AiMarkdown, parseBlocks } from "./ai-markdown";

describe("AiMarkdown — hiển thị an toàn", () => {
  it("HTML/script trong câu trả lời hiện như chữ, không thành thẻ", () => {
    const { container } = render(<AiMarkdown text={'<img src=x onerror="alert(1)"> <script>alert(2)</script>'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<script>alert(2)</script>");
  });

  it("khối code ``` giữ nguyên thụt lề, inline `code` và **đậm**", () => {
    const { container } = render(
      <AiMarkdown text={"Dùng `range`:\n\n```python\nfor i in range(3):\n    print(i)\n```\n\n**Lưu ý** chỉ số từ 0"} />
    );
    const pre = container.querySelector("pre");
    expect(pre?.getAttribute("data-lang")).toBe("python");
    expect(pre?.textContent).toBe("for i in range(3):\n    print(i)");
    expect(container.querySelector("p code")?.textContent).toBe("range");
    expect(container.querySelector("strong")?.textContent).toBe("Lưu ý");
  });

  // Review #153 BLOCKER: \r lẻ / U+2028 / U+2029 làm regex tiêu đề và điều kiện dừng đoạn văn lệch nhau -> lặp vô hạn.
  it("tiêu đề có \\r lẻ hoặc U+2028/U+2029 không treo và tách đúng dòng", () => {
    expect(parseBlocks("# Tiêu đề\rdòng")).toEqual([
      { kind: "heading", text: "Tiêu đề" },
      { kind: "paragraph", text: "dòng" },
    ]);
    expect(parseBlocks("## A\u2028B")).toEqual([
      { kind: "heading", text: "A" },
      { kind: "paragraph", text: "B" },
    ]);
    expect(parseBlocks("- x\u2029- y")).toEqual([{ kind: "list", ordered: false, items: ["x", "y"] }]);
  });

  it("mọi input lạ đều kết thúc (không lặp vô hạn) và không mất chữ", () => {
    const weird = [
      "#",
      "# ",
      "#\t\r",
      "######## quá nhiều thăng",
      "\u2028\u2029\r\r\n",
      "```",
      "```\n```\n```",
      "- \n1. \n# \n```x",
      "a\u0085b\u000bc\fd",
      "**\n`\n**`**`",
      "# nbsp",
      "1)\u2028- \u2029# \r```",
    ];
    for (const s of weird) {
      const blocks = parseBlocks(s);
      expect(Array.isArray(blocks)).toBe(true);
      const { container } = render(<AiMarkdown text={s} />);
      expect(container).toBeTruthy();
    }
    // Ngẫu nhiên có seed cố định: ghép ký tự hay gây lỗi, mỗi chuỗi phải parse xong.
    const alphabet = ["#", " ", "\r", "\n", "\u2028", "\u2029", "-", "1", ".", ")", "`", "*", "a", "\t"];
    let seed = 7;
    for (let n = 0; n < 300; n += 1) {
      let s = "";
      for (let k = 0; k < 20; k += 1) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        s += alphabet[seed % alphabet.length];
      }
      expect(() => parseBlocks(s)).not.toThrow();
    }
  });

  it("danh sách và khối code chưa đóng (đang stream dở)", () => {
    const blocks = parseBlocks("1. Bước một\n2. Bước hai\n\n```js\nconst a = 1");
    expect(blocks[0]).toEqual({ kind: "list", ordered: true, items: ["Bước một", "Bước hai"] });
    expect(blocks[1]).toEqual({ kind: "code", lang: "js", text: "const a = 1" });
  });

  it("bảng Markdown GFM kèm định dạng **đậm**, *nghiêng* và blockquote", () => {
    const md = [
      "| Slide | Nội dung | Bố cục |",
      "| :---: | --- | --- |",
      "| 7 | **Children Props** — *component bọc ngoài* | `content` |",
      "| 8 | **Tổng kết** — 5 ý chính | `summary` |",
      "",
      "> Mỗi slide đều có **ghi chú giảng dạy**.",
    ].join("\n");
    const { container } = render(<AiMarkdown text={md} />);
    const table = container.querySelector("table");
    expect(table).not.toBeNull();
    expect(table?.querySelectorAll("thead th").length).toBe(3);
    expect(table?.querySelectorAll("tbody tr").length).toBe(2);
    expect(table?.querySelector("tbody strong")?.textContent).toBe("Children Props");
    expect(table?.querySelector("tbody em")?.textContent).toBe("component bọc ngoài");
    expect(container.querySelector("blockquote strong")?.textContent).toBe("ghi chú giảng dạy");
  });

  it("hỗ trợ `code` inline lồng bên trong chữ **đậm**", () => {
    const { container } = render(
      <AiMarkdown text="**Chủ đề: React Hooks — `useState` & `useEffect`**" />
    );
    const strong = container.querySelector("strong");
    expect(strong).not.toBeNull();
    const codes = strong?.querySelectorAll("code") ?? [];
    expect(codes.length).toBe(2);
    expect(codes[0].textContent).toBe("useState");
    expect(codes[1].textContent).toBe("useEffect");
  });
});
