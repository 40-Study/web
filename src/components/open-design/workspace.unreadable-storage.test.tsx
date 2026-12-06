/**
 * Bản lưu cũ không đọc được: workspace phải sao lưu nguyên văn trước lần ghi đầu tiên, cảnh báo phải đúng với
 * điều đã xảy ra, và khi không sao lưu được thì không ghi đè bản gốc. Render workspace thật, chỉ mock dịch vụ mạng.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, afterAll, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import {
  MESSAGE_TEXT_MAX,
  projectBackupStorageKey,
  projectStorageKey,
} from "@/lib/open-design/project";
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
const BACKED_UP = /Bản gốc đã được sao lưu/;
const NOT_BACKED_UP = /chưa sao lưu được/;

/** "Tạo mới" nằm trong menu của tiêu đề ForteX AI. */
async function createFromMenu() {
  await userEvent.click(await screen.findByRole("button", { name: "ForteX AI" }));
  await userEvent.click(await screen.findByRole("menuitem", { name: "Tạo mới" }));
}

describe("OpenDesignWorkspace: bản lưu cũ không đọc được", () => {
  let storageSpy: ReturnType<typeof vi.spyOn> | undefined;
  // jsdom không có scrollIntoView; chỉ là hiệu ứng cuộn, không ảnh hưởng dữ liệu được kiểm tra. Gỡ sau bộ test.
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterAll(() => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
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
  afterEach(() => {
    vi.restoreAllMocks();
    storageSpy?.mockRestore();
    storageSpy = undefined;
    useAuthStore.setState({
      isAuthenticated: false,
      activeRole: null,
      user: null,
      sessionStatus: "checking",
    });
  });

  it("sao lưu bản gốc, cảnh báo đúng, và lần lưu đầu không xoá bản gốc", async () => {
    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByText(BACKED_UP)).toBeTruthy();
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);

    await createFromMenu();

    await waitFor(() => expect(localStorage.getItem(projectStorageKey(USER))).not.toBe(CORRUPT));
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
    expect(screen.queryByText(BACKED_UP)).not.toBeNull();
  }, 20_000);

  it("khi không sao lưu được thì không ghi đè khoá chính và cảnh báo nói rõ điều đó", async () => {
    const realSetItem = Storage.prototype.setItem;
    storageSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (key.startsWith(projectBackupStorageKey(USER))) {
        throw new DOMException("quota", "QuotaExceededError");
      }
      realSetItem.call(this, key, value);
    });

    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByText(NOT_BACKED_UP)).toBeTruthy();
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBeNull();

    await createFromMenu();

    await waitFor(() => expect(screen.queryByText(NOT_BACKED_UP)).not.toBeNull());
    expect(localStorage.getItem(projectStorageKey(USER))).toBe(CORRUPT);
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBeNull();
  }, 20_000);

  it("cắt lời nhắn AI quá dài, không ghép thêm dòng tóm tắt của web", async () => {
    localStorage.removeItem(projectStorageKey(USER));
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
      expect(reply?.text.length).toBeLessThanOrEqual(MESSAGE_TEXT_MAX);
      expect(reply?.text.endsWith("…")).toBe(true);
      expect(reply?.text).not.toContain("Đã tạo 1 slide");
    });
    expect(screen.queryByText(/Chưa lưu được trên trình duyệt/)).toBeNull();
  }, 20_000);

  async function sendAndReadReply(message: string) {
    localStorage.removeItem(projectStorageKey(USER));
    vi.mocked(openDesignService.generate).mockResolvedValueOnce({
      message,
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
    fireEvent.change(await screen.findByPlaceholderText(/Mô tả ý tưởng/), { target: { value: "Soạn một slide" } });
    fireEvent.click(await screen.findByRole("button", { name: "Gửi tin nhắn" }));
    return waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(projectStorageKey(USER)) ?? "[]");
      const reply = stored[0]?.messages?.find((m: { role: string }) => m.role === "assistant");
      expect(reply).toBeTruthy();
      return reply.text as string;
    });
  }

  it("lượt tạo slide: tin nhắn chỉ là lời AI, không có dòng 'Đã tạo N slide' do web ghép thêm", async () => {
    const text = await sendAndReadReply("Đã soạn 1 slide mở đầu. Bạn muốn thêm ví dụ không?");
    expect(text).toBe("Đã soạn 1 slide mở đầu. Bạn muốn thêm ví dụ không?");
  }, 20_000);

  it("AI không nói gì: dùng dòng tóm tắt của web thay cho tin nhắn trống", async () => {
    const text = await sendAndReadReply("  ");
    expect(text).toContain("Đã tạo 1 slide.");
  }, 20_000);

  it("tải nguyên văn bản sao lưu; huỷ xác nhận thì giữ nguyên bản sao lưu", async () => {
    const createObjectURL = vi.fn(() => "blob:qa");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    try {
      renderWithQuery(<OpenDesignWorkspace />);
      expect(await screen.findByText(BACKED_UP)).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "Tải bản sao lưu" }));
      expect(createObjectURL).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole("button", { name: "Xoá bản sao lưu" }));
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
    } finally {
      confirm.mockRestore();
      Reflect.deleteProperty(URL, "createObjectURL");
    }
  }, 20_000);

  it("xoá khi lần đọc đã lỗi: sao lưu lại bản đang không đọc được trước khi cho ghi đè", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByText(BACKED_UP)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xoá bản sao lưu" }));
    await waitFor(() => expect(screen.queryByText(BACKED_UP)).not.toBeNull());
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
    expect(confirm).toHaveBeenCalledTimes(1);
    confirm.mockRestore();
  }, 20_000);

  it("xoá khi dữ liệu đọc được: bản sao lưu cũ biến mất và chỉ báo đã xoá", async () => {
    localStorage.setItem(projectStorageKey(USER), "[]");
    localStorage.setItem(projectBackupStorageKey(USER), CORRUPT);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderWithQuery(<OpenDesignWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: "Xoá bản sao lưu" }));
    expect(await screen.findByText("Đã xoá bản sao lưu.")).toBeTruthy();
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBeNull();
    expect(screen.queryByRole("button", { name: "Xoá bản sao lưu" })).toBeNull();
    confirm.mockRestore();
  }, 20_000);

  it("khi đang chặn ghi do quota, xoá bản cũ rồi sao lưu bản không đọc được trước lần lưu kế tiếp", async () => {
    // Bản sao lưu cũ (A) chiếm khoá gốc; bản không đọc được (B) không đủ chỗ để sao lưu thêm.
    const OLD = '[{"bad":"A"}]';
    localStorage.setItem(projectBackupStorageKey(USER), OLD);
    let quotaFull = true;
    const realSetItem = Storage.prototype.setItem;
    storageSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (quotaFull && key.startsWith(projectBackupStorageKey(USER))) {
        throw new DOMException("quota", "QuotaExceededError");
      }
      realSetItem.call(this, key, value);
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByText(NOT_BACKED_UP)).toBeTruthy();
    expect(localStorage.getItem(projectStorageKey(USER))).toBe(CORRUPT);

    quotaFull = false;
    fireEvent.click(await screen.findByRole("button", { name: "Xoá bản sao lưu" }));
    await waitFor(() => expect(screen.queryByText(BACKED_UP)).not.toBeNull());
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);

    await createFromMenu();
    await waitFor(() => expect(localStorage.getItem(projectStorageKey(USER))).not.toBe(CORRUPT));
    expect(localStorage.getItem(projectBackupStorageKey(USER))).toBe(CORRUPT);
  }, 20_000);

  it("khi dữ liệu chính không đọc được và chưa có bản sao lưu: vẫn hiện banner và nút tải về", async () => {
    const createObjectURL = vi.fn(() => "blob:qa");
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const realSetItem = Storage.prototype.setItem;
    storageSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (key.startsWith(projectBackupStorageKey(USER))) {
        throw new DOMException("quota", "QuotaExceededError");
      }
      realSetItem.call(this, key, value);
    });
    try {
      renderWithQuery(<OpenDesignWorkspace />);
      expect(await screen.findByText(NOT_BACKED_UP)).toBeTruthy();
      expect(screen.queryByText("Bản lưu hiện không đọc được và chưa có bản sao lưu.")).not.toBeNull();
      expect(screen.queryByRole("button", { name: "Xoá bản sao lưu" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Tải bản sao lưu" }));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
    } finally {
      Reflect.deleteProperty(URL, "createObjectURL");
    }
  }, 20_000);
});
