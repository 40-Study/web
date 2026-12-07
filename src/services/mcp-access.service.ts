/**
 * Kết nối AI agent qua MCP (backend `internal/handler/mcp_*`): token cá nhân có phạm vi, ứng dụng đã kết nối qua OAuth,
 * nhật ký gọi tool, và API của trang đồng ý OAuth. Bản rõ của token chỉ có trong phản hồi tạo token.
 */
import { api } from "@/lib/api-client";

type Envelope<T> = { message: string; data: T };

export interface McpScope {
  id: string;
  label: string;
  description: string;
  tools: string[];
  /** Học phí, ví, doanh thu: không chọn sẵn. */
  sensitive: boolean;
  /** Quyền thao tác (gửi tin, sửa lịch...): AI chỉ chuẩn bị, mỗi lần thực hiện đều cần bạn đồng ý. Không chọn sẵn. */
  write?: boolean;
}

export interface McpConfig {
  role: string;
  allowed: boolean;
  scopes: McpScope[];
  expiry_days: number[];
  default_expiry_days: number;
  max_tokens: number;
  mcp_url: string;
}

export interface McpToken {
  id: string;
  name: string;
  role: string;
  token_prefix: string;
  scopes: string[];
  expires_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

export interface McpCreatedToken {
  token: McpToken;
  plaintext: string;
  mcp_url: string;
}

export interface McpConnectedApp {
  id: string;
  client_id: string;
  client_name: string;
  role: string;
  scopes: string[];
  expires_at: string;
  last_used_at: string | null;
  created_at: string;
}

export interface McpToolCall {
  id: string;
  tool: string;
  ok: boolean;
  error_code?: string;
  created_at: string;
}

export interface McpAuthorizeParams {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  code_challenge: string;
  code_challenge_method: string;
  state: string;
  scope: string;
  resource: string;
}

export interface McpAuthorizeInfo {
  client_name: string;
  redirect_host: string;
  role: string;
  role_allowed: boolean;
  scopes: McpScope[];
  requested_scopes: string[];
}

export const mcpAccessService = {
  config: async () => (await api.get<Envelope<McpConfig>>("/me/mcp/config")).data.data,
  listTokens: async () => (await api.get<Envelope<McpToken[]>>("/me/mcp/tokens")).data.data,
  createToken: async (body: { name: string; scopes: string[]; expiry_days: number }) =>
    (await api.post<Envelope<McpCreatedToken>>("/me/mcp/tokens", body)).data.data,
  revokeToken: async (id: string) => {
    await api.delete(`/me/mcp/tokens/${encodeURIComponent(id)}`);
  },
  revokeAll: async () => (await api.post<Envelope<{ revoked: number; revoked_apps: number }>>("/me/mcp/tokens/revoke-all")).data.data,
  tokenCalls: async (id: string) =>
    (await api.get<Envelope<McpToolCall[]>>(`/me/mcp/tokens/${encodeURIComponent(id)}/calls`)).data.data,
  listApps: async () => (await api.get<Envelope<McpConnectedApp[]>>("/me/mcp/apps")).data.data,
  revokeApp: async (id: string) => {
    await api.delete(`/me/mcp/apps/${encodeURIComponent(id)}`);
  },
  appCalls: async (id: string) =>
    (await api.get<Envelope<McpToolCall[]>>(`/me/mcp/apps/${encodeURIComponent(id)}/calls`)).data.data,
  authorizeInfo: async (params: McpAuthorizeParams) =>
    (await api.get<Envelope<McpAuthorizeInfo>>("/oauth/authorize/info", { params })).data.data,
  /** `role`: vai trò trang đồng ý đã hiện; backend từ chối nếu vai trò đang hoạt động đã đổi. */
  authorizeDecision: async (params: McpAuthorizeParams, approve: boolean, scopes: string[], role: string) =>
    (await api.post<Envelope<{ redirect_to: string }>>("/oauth/authorize/decision", { ...params, approve, scopes, role })).data.data,
};
