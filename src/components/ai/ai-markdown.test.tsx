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

  it("danh sách và khối code chưa đóng (đang stream dở)", () => {
    const blocks = parseBlocks("1. Bước một\n2. Bước hai\n\n```js\nconst a = 1");
    expect(blocks[0]).toEqual({ kind: "list", ordered: true, items: ["Bước một", "Bước hai"] });
    expect(blocks[1]).toEqual({ kind: "code", lang: "js", text: "const a = 1" });
  });
});
