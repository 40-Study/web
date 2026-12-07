/**
 * Trang đồng ý OAuth: khách bị đưa đi đăng nhập rồi quay lại đúng URL; người dùng chỉ thu hẹp được quyền ứng dụng xin;
 * Cho phép / Từ chối chuyển trình duyệt về URL backend trả; yêu cầu sai hiện lỗi, không chuyển hướng.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";

const svc = vi.hoisted(() => ({ authorizeInfo: vi.fn(), authorizeDecision: vi.fn() }));
vi.mock("@/services/mcp-access.service", () => ({ mcpAccessService: svc }));
const replace = vi.fn();
const QUERY =
  "client_id=fxc_1&redirect_uri=https%3A%2F%2Fclaude.ai%2Fapi%2Fmcp%2Fauth_callback&response_type=code&code_challenge=" +
  "x".repeat(43) + "&code_challenge_method=S256&state=st&scope=children%3Aread+tuition%3Aread";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/oauth/authorize",
  useSearchParams: () => new URLSearchParams(QUERY),
}));

import { McpOAuthConsent } from "./mcp-oauth-consent";

const info = {
  client_name: "Claude",
  redirect_host: "https://claude.ai",
  role: "PARENT",
  role_allowed: true,
  scopes: [
    { id: "children:read", label: "Việc học của con", description: "", tools: [], sensitive: false },
    { id: "tuition:read", label: "Học phí", description: "", tools: [], sensitive: true },
  ],
  requested_scopes: ["children:read", "tuition:read"],
};
const assign = vi.fn();

beforeEach(() => {
  svc.authorizeInfo.mockReset();
  svc.authorizeDecision.mockReset();
  replace.mockReset();
  assign.mockReset();
  Object.defineProperty(window, "location", { configurable: true, value: { ...window.location, assign } });
  useAuthStore.setState({ sessionStatus: "authenticated", isAuthenticated: true, activeRole: "PARENT" });
});

describe("McpOAuthConsent", () => {
  it("khách: đưa đi đăng nhập kèm redirect về chính trang đồng ý", async () => {
    useAuthStore.setState({ sessionStatus: "anonymous", isAuthenticated: false });
    renderWithQuery(<McpOAuthConsent />);
    await waitFor(() => expect(replace).toHaveBeenCalled());
    const target = replace.mock.calls[0][0] as string;
    expect(target.startsWith("/login?redirect=")).toBe(true);
    expect(decodeURIComponent(target)).toContain("/oauth/authorize?client_id=fxc_1");
    expect(svc.authorizeInfo).not.toHaveBeenCalled();
  });

  it("thu hẹp quyền rồi cho phép: gửi đúng phạm vi đã chọn và chuyển về ứng dụng", async () => {
    svc.authorizeInfo.mockResolvedValue(info);
    svc.authorizeDecision.mockResolvedValue({ redirect_to: "https://claude.ai/api/mcp/auth_callback?code=c&state=st" });
    renderWithQuery(<McpOAuthConsent />);
    expect(await screen.findByText(/“Claude” muốn kết nối/)).toBeTruthy();
    expect(screen.getByText("https://claude.ai")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Học phí/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cho phép" }));
    await waitFor(() => expect(svc.authorizeDecision).toHaveBeenCalled());
    const [params, approve, scopes, role] = svc.authorizeDecision.mock.calls[0];
    expect(role).toBe("PARENT");
    expect(params.client_id).toBe("fxc_1");
    expect(params.code_challenge_method).toBe("S256");
    expect(approve).toBe(true);
    expect(scopes).toEqual(["children:read"]);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://claude.ai/api/mcp/auth_callback?code=c&state=st"));
  });

  it("từ chối: không gửi phạm vi nào", async () => {
    svc.authorizeInfo.mockResolvedValue(info);
    svc.authorizeDecision.mockResolvedValue({ redirect_to: "https://claude.ai/api/mcp/auth_callback?error=access_denied" });
    renderWithQuery(<McpOAuthConsent />);
    fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }));
    await waitFor(() => expect(svc.authorizeDecision).toHaveBeenCalledWith(expect.anything(), false, [], "PARENT"));
  });

  it("bỏ hết quyền thì không bấm được Cho phép", async () => {
    svc.authorizeInfo.mockResolvedValue({ ...info, requested_scopes: ["children:read"] });
    renderWithQuery(<McpOAuthConsent />);
    fireEvent.click(await screen.findByRole("checkbox", { name: /Việc học của con/ }));
    expect((screen.getByRole("button", { name: "Cho phép" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("bị nhúng trong khung của trang khác: không hiện nút đồng ý", async () => {
    svc.authorizeInfo.mockResolvedValue(info);
    const top = window.top;
    Object.defineProperty(window, "top", { configurable: true, value: {} });
    try {
      renderWithQuery(<McpOAuthConsent />);
      expect(await screen.findByText(/phải được mở trực tiếp/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Cho phép" })).toBeNull();
    } finally {
      Object.defineProperty(window, "top", { configurable: true, value: top });
    }
  });

  it("yêu cầu không hợp lệ: hiện lỗi, không chuyển hướng", async () => {
    svc.authorizeInfo.mockRejectedValue(new Error("bad"));
    renderWithQuery(<McpOAuthConsent />);
    expect(await screen.findByText("Yêu cầu kết nối không hợp lệ")).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
  });
});
