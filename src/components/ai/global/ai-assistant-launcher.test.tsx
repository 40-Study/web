import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const health = vi.hoisted(() => vi.fn());
vi.mock("@/services/ai.service", async (orig) => ({
  ...(await orig<typeof import("@/services/ai.service")>()),
  aiService: { chat: vi.fn(), health },
}));

import { useAuthStore } from "@/stores/auth.store";
import { chatStorageKey } from "../chat-storage";
import { AiAssistantLauncher, isAssistantHiddenOn, isAssistantShortcut } from "./ai-assistant-launcher";
import { useAiAssistantSuppressionStore } from "./ai-assistant-suppression";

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
afterEach(() => {
  useAuthStore.setState({ user: null, isAuthenticated: false, activeRole: null });
  useAiAssistantSuppressionStore.setState({ count: 0 });
});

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

  it("Ctrl+J bật tắt ngăn trợ lý; J không kèm phím bổ trợ thì không", async () => {
    signIn("TEACHER");
    renderLauncher();
    fireEvent.keyDown(window, { code: "KeyJ" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    await screen.findByRole("dialog");
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("phím tắt theo hệ điều hành: ⌘J trên macOS, Ctrl+J ở hệ khác; bỏ qua trong trình soạn mã/soạn thảo", () => {
    const key = (over: Partial<KeyboardEventInit> & { target?: EventTarget }) => ({
      code: "KeyJ",
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      target: document.body,
      ...over,
    });
    expect(isAssistantShortcut(key({ metaKey: true }), "mac")).toBe(true);
    expect(isAssistantShortcut(key({ ctrlKey: true }), "mac")).toBe(false);
    expect(isAssistantShortcut(key({ ctrlKey: true }), "other")).toBe(true);
    expect(isAssistantShortcut(key({ metaKey: true }), "other")).toBe(false);
    expect(isAssistantShortcut(key({ ctrlKey: true, shiftKey: true }), "other")).toBe(false);
    expect(isAssistantShortcut(key({ ctrlKey: true, code: "KeyK" }), "other")).toBe(false);

    document.body.innerHTML =
      '<div class="monaco-editor"><textarea id="m"></textarea></div><div contenteditable="true"><p id="t">x</p></div><input id="plain" />';
    expect(isAssistantShortcut(key({ ctrlKey: true, target: document.getElementById("m")! }), "other")).toBe(false);
    expect(isAssistantShortcut(key({ ctrlKey: true, target: document.getElementById("t")! }), "other")).toBe(false);
    expect(isAssistantShortcut(key({ ctrlKey: true, target: document.getElementById("plain")! }), "other")).toBe(true);
    document.body.innerHTML = "";
  });

  it("đang làm bài có chấm điểm: ẩn nút, tắt phím tắt; bắt đầu làm bài khi ngăn đang mở thì ngăn đóng lại", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");

    act(() => useAiAssistantSuppressionStore.getState().acquire());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(launcher()).toBeNull();
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => useAiAssistantSuppressionStore.getState().release());
    expect(launcher()).toBeTruthy();
  });

  it("khi ngăn mở, phần còn lại của trang bị ẩn khỏi trình đọc màn hình; đóng thì hết", async () => {
    signIn("STUDENT");
    const { container } = renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    await waitFor(() => expect(container.getAttribute("aria-hidden")).toBe("true"));
    expect(screen.getByTestId("ai-assistant-drawer").parentElement).toBe(document.body);
    fireEvent.keyDown(screen.getByLabelText("Câu hỏi cho trợ lý AI"), { key: "Escape" });
    await waitFor(() => expect(container.getAttribute("aria-hidden")).toBeNull());
  });

  it("Esc khi bảng đính kèm đang mở chỉ đóng bảng đó, ngăn trợ lý vẫn mở", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: /^Đính kèm/ }));
    const picker = await screen.findByRole("group", { name: "Chọn mục đính kèm" });
    fireEvent.keyDown(picker.querySelector("button")!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("group", { name: "Chọn mục đính kèm" })).toBeNull());
    expect(screen.queryByRole("dialog")).toBeTruthy();
  });

  it("đóng rồi mở lại ngăn: bản nháp đang gõ vẫn còn (khung chat không bị dựng lại)", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    fireEvent.change(screen.getByLabelText("Câu hỏi cho trợ lý AI"), { target: { value: "nháp dở" } });
    fireEvent.click(screen.getByRole("button", { name: "Đóng trợ lý AI" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    expect((screen.getByLabelText("Câu hỏi cho trợ lý AI") as HTMLTextAreaElement).value).toBe("nháp dở");
  });

  it("bấm vào khung chat không đóng ngăn", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    const input = screen.getByLabelText("Câu hỏi cho trợ lý AI");
    fireEvent.pointerDown(input);
    fireEvent.mouseDown(input);
    fireEvent.click(input);
    expect(screen.queryByRole("dialog")).toBeTruthy();
  });

  it("Esc khi đang gõ bằng bộ gõ (IME) không đóng ngăn", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    await screen.findByRole("dialog");
    fireEvent.keyDown(screen.getByLabelText("Câu hỏi cho trợ lý AI"), { key: "Escape", isComposing: true });
    expect(screen.queryByRole("dialog")).toBeTruthy();
  });

  it("đăng xuất / mất phiên: xoá cuộc trò chuyện AI đã lưu trong trình duyệt", async () => {
    signIn("PARENT");
    localStorage.setItem(chatStorageKey("u1"), JSON.stringify({ sessionId: "s", messages: [] }));
    localStorage.setItem(chatStorageKey("someone-else"), JSON.stringify({ sessionId: "s2", messages: [] }));
    localStorage.setItem("unrelated", "keep");
    renderLauncher();
    expect(localStorage.getItem(chatStorageKey("u1"))).not.toBeNull();
    act(() => useAuthStore.setState({ user: null, isAuthenticated: false, activeRole: null }));
    await waitFor(() => expect(localStorage.getItem(chatStorageKey("u1"))).toBeNull());
    expect(localStorage.getItem(chatStorageKey("someone-else"))).toBeNull();
    expect(localStorage.getItem("unrelated")).toBe("keep");
  });

  it("Tab ở phần tử cuối quay về phần tử đầu trong ngăn (giữ focus)", async () => {
    signIn("STUDENT");
    renderLauncher();
    fireEvent.click(launcher()!);
    const dialog = await screen.findByRole("dialog");
    // Nút X dựng sẵn của Sheet bị ẩn bằng CSS; vòng Tab chạy trong khung chat của ngăn.
    const panel = dialog.querySelector("section")!;
    const focusables = panel.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), textarea:not([disabled])");
    const last = focusables[focusables.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(focusables[0]);
    focusables[0].focus();
    fireEvent.keyDown(focusables[0], { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("trong phòng học trực tuyến nút gọn ở góc dưới trái, tránh thanh bảng trắng (trái giữa) và cột công cụ (phải)", () => {
    vi.mocked(usePathname).mockReturnValue("/rooms/r1");
    signIn("STUDENT");
    renderLauncher();
    const cls = launcher()!.className;
    expect(cls).toContain("left-3");
    expect(cls).not.toContain("top-1/2");
    expect(cls).not.toContain("right-");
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
