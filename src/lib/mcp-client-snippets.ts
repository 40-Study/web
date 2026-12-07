/**
 * Đoạn cấu hình để dán vào các ứng dụng AI phổ biến khi nối với máy chủ MCP của nền tảng.
 * Token và URL được kiểm theo mẫu chặt trước khi chèn vào lệnh shell / JSON, để một giá trị lạ không thể phá cú pháp
 * (chèn lệnh) của đoạn cấu hình người dùng sẽ chạy.
 */

export const MCP_SERVER_KEY = "fortex";

const TOKEN_RE = /^fxm_[A-Za-z0-9_-]{40,100}$/;
const URL_RE = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/;

export function isSafeMcpToken(token: string): boolean {
  return TOKEN_RE.test(token);
}

export function isSafeMcpUrl(url: string): boolean {
  return URL_RE.test(url);
}

export type McpClientId = "claude-code" | "cursor" | "vscode" | "claude-desktop";

export interface McpSnippet {
  id: McpClientId;
  label: string;
  /** Nơi dán đoạn cấu hình. */
  where: string;
  language: "bash" | "json";
  code: string;
}

/** Đoạn cấu hình cho từng ứng dụng; trả mảng rỗng nếu token hoặc URL không qua kiểm tra. */
export function buildMcpSnippets(url: string, token: string): McpSnippet[] {
  if (!isSafeMcpUrl(url) || !isSafeMcpToken(token)) return [];
  const auth = `Bearer ${token}`;
  const json = (v: unknown) => JSON.stringify(v, null, 2);
  return [
    {
      id: "claude-code",
      label: "Claude Code",
      where: "Chạy trong terminal",
      language: "bash",
      code: `claude mcp add --transport http ${MCP_SERVER_KEY} ${url} --header "Authorization: ${auth}"`,
    },
    {
      id: "cursor",
      label: "Cursor",
      where: "Thêm vào ~/.cursor/mcp.json",
      language: "json",
      code: json({ mcpServers: { [MCP_SERVER_KEY]: { url, headers: { Authorization: auth } } } }),
    },
    {
      id: "vscode",
      label: "VS Code",
      where: "Thêm vào .vscode/mcp.json",
      language: "json",
      code: json({ servers: { [MCP_SERVER_KEY]: { type: "http", url, headers: { Authorization: auth } } } }),
    },
    {
      id: "claude-desktop",
      label: "Ứng dụng khác (qua mcp-remote)",
      where: "Thêm vào tệp cấu hình MCP của ứng dụng (vd claude_desktop_config.json)",
      language: "json",
      code: json({
        mcpServers: {
          [MCP_SERVER_KEY]: {
            command: "npx",
            args: ["-y", "mcp-remote", url, "--header", "Authorization:${AUTH_HEADER}"],
            env: { AUTH_HEADER: auth },
          },
        },
      }),
    },
  ];
}
