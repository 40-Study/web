/**
 * Cài đặt > Kết nối AI: tạo token (mặc định không chọn quyền nhạy cảm, token hiện một lần kèm đoạn cấu hình),
 * thu hồi có hỏi lại, vai trò không được phép thì không có nút tạo.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { useAuthStore } from "@/stores/auth.store";

const svc = vi.hoisted(() => ({
  config: vi.fn(),
  listTokens: vi.fn(),
  listApps: vi.fn(),
  createToken: vi.fn(),
  revokeToken: vi.fn(),
  revokeApp: vi.fn(),
  revokeAll: vi.fn(),
  tokenCalls: vi.fn(),
  appCalls: vi.fn(),
}));
vi.mock("@/services/mcp-access.service", () => ({ mcpAccessService: svc }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AiConnectSettings } from "./ai-connect-settings";

const PLAINTEXT = "fxm_" + "A".repeat(43);
const parentConfig = {
  role: "PARENT",
  allowed: true,
  scopes: [
    { id: "courses:read", label: "Khoá học công khai", description: "Tìm khoá học", tools: ["search_courses"], sensitive: false },
    { id: "children:read", label: "Việc học của con", description: "Lịch, điểm của con", tools: ["list_my_children"], sensitive: false },
    { id: "tuition:read", label: "Học phí", description: "Học phí của con", tools: ["get_child_tuition"], sensitive: true },
    { id: "calendar:write", label: "Thêm lịch cá nhân", description: "Thêm sự kiện", tools: ["create_personal_event"], sensitive: false, write: true },
  ],
  expiry_days: [7, 30, 90, 365],
  default_expiry_days: 90,
  max_tokens: 10,
  mcp_url: "https://api.fortex.ai.vn/api/mcp",
};
const existing = {
  id: "t1", name: "Claude trên laptop", role: "PARENT", token_prefix: "fxm_abcd…wxyz", scopes: ["children:read"],
  expires_at: "2027-03-01T00:00:00Z", last_used_at: null, created_at: "2026-12-01T00:00:00Z",
};

beforeEach(() => {
  Object.values(svc).forEach((f) => f.mockReset());
  useAuthStore.setState({ isAuthenticated: true, activeRole: "PARENT" });
  svc.config.mockResolvedValue(parentConfig);
  svc.listTokens.mockResolvedValue([existing]);
  svc.listApps.mockResolvedValue([]);
});

describe("AiConnectSettings", () => {
  it("hiện địa chỉ MCP, token hiện có và ứng dụng đã kết nối", async () => {
    renderWithQuery(<AiConnectSettings />);
    expect(await screen.findByText("https://api.fortex.ai.vn/api/mcp")).toBeTruthy();
    expect(await screen.findByText("Claude trên laptop")).toBeTruthy();
    expect(screen.getByText(/fxm_abcd…wxyz/)).toBeTruthy();
    expect(screen.getByText("Việc học của con")).toBeTruthy();
    expect(screen.getByText("Chưa có ứng dụng nào được kết nối.")).toBeTruthy();
  });

  it("tạo token: mặc định bỏ quyền nhạy cảm, gửi đúng dữ liệu, hiện token một lần kèm cấu hình", async () => {
    svc.createToken.mockResolvedValue({ token: { ...existing, id: "t2", name: "Trợ lý AI của tôi" }, plaintext: PLAINTEXT, mcp_url: parentConfig.mcp_url });
    renderWithQuery(<AiConnectSettings />);
    fireEvent.click(await screen.findByRole("button", { name: /Tạo token/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("checkbox", { name: /Việc học của con/ }).getAttribute("data-state")).toBe("checked");
    expect(within(dialog).getByRole("checkbox", { name: /Học phí/ }).getAttribute("data-state")).toBe("unchecked");
    // Quyền thao tác nằm nhóm riêng, không bao giờ chọn sẵn kể cả khi không nhạy cảm.
    expect(within(dialog).getByText("Cho phép AI thao tác thay bạn")).toBeTruthy();
    expect(within(dialog).getByRole("checkbox", { name: /Thêm lịch cá nhân/ }).getAttribute("data-state")).toBe("unchecked");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /Khoá học công khai/ })); // bỏ chọn
    fireEvent.click(within(dialog).getByRole("button", { name: "Tạo token" }));
    await waitFor(() => expect(svc.createToken).toHaveBeenCalled());
    expect(svc.createToken.mock.calls[0][0]).toEqual({ name: "Trợ lý AI của tôi", scopes: ["children:read"], expiry_days: 90 });
    expect(await within(dialog).findByText(PLAINTEXT)).toBeTruthy();
    expect(within(dialog).getByText(/chỉ hiện/)).toBeTruthy();
    expect(within(dialog).getByText(new RegExp(`claude mcp add --transport http fortex .*Bearer ${PLAINTEXT}`))).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Tôi đã lưu token" }));
    await waitFor(() => expect(screen.queryByText(PLAINTEXT)).toBeNull());
  });

  it("thu hồi phải xác nhận rồi mới gọi API", async () => {
    svc.revokeToken.mockResolvedValue(undefined);
    renderWithQuery(<AiConnectSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Thu hồi" }));
    expect(svc.revokeToken).not.toHaveBeenCalled();
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirm).getByRole("button", { name: "Thu hồi" }));
    await waitFor(() => expect(svc.revokeToken).toHaveBeenCalled());
    expect(svc.revokeToken.mock.calls[0][0]).toBe("t1");
  });

  it("vai trò không được phép: báo chuyển vai trò, không có nút tạo token", async () => {
    svc.config.mockResolvedValue({ ...parentConfig, role: "ADMIN", allowed: false, scopes: [] });
    svc.listTokens.mockResolvedValue([]);
    renderWithQuery(<AiConnectSettings />);
    expect(await screen.findByText(/Vai trò hiện tại không dùng được kết nối AI/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Tạo token/ })).toBeNull();
  });
});
