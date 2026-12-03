import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const health = vi.hoisted(() => vi.fn());
vi.mock("@/services/ai.service", async (orig) => ({
  ...(await orig<typeof import("@/services/ai.service")>()),
  aiService: { chat: vi.fn(), health },
}));

import { useAuthStore } from "@/stores/auth.store";
import { AiAssistantLauncher, isAssistantHiddenOn } from "./ai-assistant-launcher";

function renderLauncher() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AiAssistantLauncher />
    </QueryClientProvider>
  );
}

const signIn = (activeRole: string) =>
  useAuthStore.setState({ user: { id: "u1" } as never, isAuthenticated: true, hasHydrated: true, activeRole });

const launcher = () => screen.queryByRole("button", { name: "Mở trợ lý AI" });

// Ngăn trợ lý tải lười: nạp trước module để lần mở đầu tiên không phụ thuộc tốc độ biên dịch của máy chạy test.
beforeAll(async () => {
  await import("./ai-assistant-drawer");
}, 30_000);

beforeEach(() => {
  localStorage.clear();
  health.mockReset().mockResolvedValue({ healthy: true, models_status: {} });
  vi.mocked(usePathname).mockReturnValue("/home");
});
afterEach(() => useAuthStore.setState({ user: null, isAuthenticated: false, activeRole: null }));

describe("AiAssistantLauncher", () => {
  it.each(["STUDENT", "PARENT", "TEACHER", "SYSTEM_ADMIN"])("hiện nút trợ lý cho vai trò %s", (role) => {
    signIn(role);
    renderLauncher();
    expect(launcher()).toBeTruthy();
  });

  it("chưa đăng nhập: không dựng nút, phím tắt cũng không mở gì", () => {
    useAuthStore.setState({ user: null, isAuthenticated: false, hasHydrated: true, activeRole: null });
    renderLauncher();
    expect(launcher()).toBeNull();
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("phiên chưa khôi phục xong (chưa hydrate) thì chưa hiện", () => {
    useAuthStore.setState({ user: { id: "u1" } as never, isAuthenticated: true, hasHydrated: false, activeRole: "STUDENT" });
    renderLauncher();
    expect(launcher()).toBeNull();
  });

  it.each(["/login", "/login/role", "/register/form", "/ai-chat", "/contests/abc/play", "/quizzes/q1"])(
    "ẩn trên %s",
    (path) => {
      expect(isAssistantHiddenOn(path)).toBe(true);
      vi.mocked(usePathname).mockReturnValue(path);
      signIn("STUDENT");
      renderLauncher();
      expect(launcher()).toBeNull();
    }
  );

  it.each(["/home", "/teacher/classes/c1", "/parent/children/k1", "/learn/a/b", "/rooms/r1", "/admin", "/contests/abc/result", "/quizzes"])(
    "không ẩn trên %s",
    (path) => expect(isAssistantHiddenOn(path)).toBe(false)
  );

  it("bấm nút mở ngăn trợ lý (dialog), focus vào ô nhập; Esc đóng và trả focus về nút", async () => {
    signIn("STUDENT");
    renderLauncher();
    const button = launcher()!;
    fireEvent.click(button);
    const dialog = await screen.findByRole("dialog", { name: "Trợ lý AI" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const input = screen.getByLabelText("Câu hỏi cho trợ lý AI");
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(button.getAttribute("aria-expanded")).toBe("true");

    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button);
  });

  it("Ctrl+J / ⌘+J bật tắt ngăn trợ lý; J không kèm phím bổ trợ thì không", async () => {
    signIn("TEACHER");
    renderLauncher();
    fireEvent.keyDown(window, { code: "KeyJ" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    await screen.findByRole("dialog");
    fireEvent.keyDown(window, { code: "KeyJ", metaKey: true });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Tab ở phần tử cuối quay về phần tử đầu trong ngăn (giữ focus)", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    const dialog = await screen.findByRole("dialog");
    const focusables = dialog.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), textarea:not([disabled])");
    const last = focusables[focusables.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(focusables[0]);
    focusables[0].focus();
    fireEvent.keyDown(focusables[0], { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("trong phòng học trực tuyến nút nằm mép trái, không đè thanh điều khiển ở đáy", () => {
    vi.mocked(usePathname).mockReturnValue("/rooms/r1");
    signIn("STUDENT");
    renderLauncher();
    const cls = launcher()!.className;
    expect(cls).toContain("left-3");
    expect(cls).not.toContain("bottom-");
  });

  it("đăng xuất khi ngăn đang mở: gỡ cả nút lẫn ngăn", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    useAuthStore.setState({ user: null, isAuthenticated: false, activeRole: null });
    await waitFor(() => expect(launcher()).toBeNull());
    expect(screen.queryByTestId("ai-assistant-drawer")).toBeNull();
  });
});
