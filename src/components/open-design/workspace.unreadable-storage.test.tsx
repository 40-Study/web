/**
 * Bản lưu cũ không đọc được: workspace phải sao lưu nguyên văn trước lần ghi đầu tiên, và cảnh báo phải đúng với
 * điều đã xảy ra (bản gốc còn trong khoá backup). Render workspace thật, chỉ mock dịch vụ mạng.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { MESSAGE_TEXT_MAX, projectBackupStorageKey, projectStorageKey } from "@/lib/open-design/project";
import { openDesignService } from "@/services/open-design.service";
import { useAuthStore } from "@/stores/auth.store";

vi.mock("@/services/open-design.service", () => ({
  openDesignService: {
    status: vi.fn().mockResolvedValue({ configured: true }),
    generate: vi.fn(),
  },
}));

import { OpenDesignWorkspace } from "./workspace";

const USER = "u-teacher";
const CORRUPT = '[{"bad":1}]';
const UNREADABLE = /Không đọc được bản lưu cũ/;

describe("OpenDesignWorkspace: bản lưu cũ không đọc được", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(projectStorageKey(USER), CORRUPT);
    useAuthStore.setState({
      isAuthenticated: true,
      hasHydrated: true,
      sessionStatus: "authenticated",
      activeRole: "TEACHER",
      user: { id: USER, name: "GV", email: "gv@x.vn" } as never,
    });
  });
  afterEach(() =>
    useAuthStore.setState({
      isAuthenticated: false,
      activeRole: null,
      user: null,
      sessionStatus: "checking",
    })
  );

  it("sao lưu bản gốc, cảnh báo đúng, và lần lưu đầu không xoá bản gốc", async () => {
    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByText(/Bản gốc đã được sao lưu/)).toBeTruthy();
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);

    fireEvent.click((await screen.findAllByRole("button", { name: /Tạo mới/ }))[0]);

    await waitFor(() =>
      expect(localStorage.getItem(projectStorageKey(USER))).not.toBe(CORRUPT)
    );
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
    expect(screen.queryByText(UNREADABLE)).not.toBeNull();
  }, 20_000);

  it("cắt câu trả lời AI dài theo giới hạn lưu, không làm hỏng bản lưu", async () => {
    localStorage.removeItem(projectStorageKey(USER));
    // jsdom không có scrollIntoView; thanh cuộn chỉ là hiệu ứng hiển thị, không ảnh hưởng dữ liệu đang kiểm tra.
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(openDesignService.generate).mockResolvedValueOnce({
      message: "x".repeat(MESSAGE_TEXT_MAX + 500),
      artifact: {
        kind: "slides",
        title: "Bài 1",
        slides: [{ title: "Mở đầu", subtitle: "", bullets: ["ý 1"], notes: "", layout: "cover" }],
      },
      thinking: "",
      steps: [],
      saveTarget: undefined,
      durationMs: 1,
    } as never);
    renderWithQuery(<OpenDesignWorkspace />);
    const box = await screen.findByPlaceholderText(/Mô tả ý tưởng/);
    fireEvent.change(box, { target: { value: "Soạn một slide" } });
    fireEvent.click(await screen.findByRole("button", { name: "Gửi tin nhắn" }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(projectStorageKey(USER)) ?? "[]");
      const reply = stored[0]?.messages?.find((m: { role: string }) => m.role === "assistant");
      expect(reply?.text.length).toBe(MESSAGE_TEXT_MAX);
    });
    expect(screen.queryByText(/Chưa lưu được trên trình duyệt/)).toBeNull();
  }, 20_000);
});
