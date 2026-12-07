import { describe, expect, it } from "vitest";
import { buildMcpSnippets, isSafeMcpToken, isSafeMcpUrl } from "./mcp-client-snippets";

const TOKEN = "fxm_" + "a".repeat(43);
const URL = "https://api.fortex.ai.vn/api/mcp";

describe("buildMcpSnippets", () => {
  it("dựng đủ 4 ứng dụng với URL và token", () => {
    const snippets = buildMcpSnippets(URL, TOKEN);
    expect(snippets.map((s) => s.id)).toEqual(["claude-code", "cursor", "vscode", "claude-desktop"]);
    for (const s of snippets) {
      expect(s.code).toContain(URL);
      expect(s.code).toContain(TOKEN);
      if (s.language === "json") expect(() => JSON.parse(s.code)).not.toThrow();
    }
    expect(snippets[0].code).toBe(`claude mcp add --transport http fortex ${URL} --header "Authorization: Bearer ${TOKEN}"`);
  });

  it("từ chối giá trị có thể phá cú pháp lệnh", () => {
    expect(buildMcpSnippets(URL, `${TOKEN}"; rm -rf ~; "`)).toEqual([]);
    expect(buildMcpSnippets(`${URL}" && curl evil`, TOKEN)).toEqual([]);
    expect(buildMcpSnippets("javascript:alert(1)", TOKEN)).toEqual([]);
    expect(isSafeMcpToken("fxr_" + "a".repeat(43))).toBe(false);
    expect(isSafeMcpUrl("http://localhost:5001/api/mcp")).toBe(true);
  });
});
