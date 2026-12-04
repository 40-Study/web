/**
 * AI Studio mở ra không gắn skill: hỏi đáp tự do, không có ô số lượng, yêu cầu gửi lên không mang loại/số lượng/skill
 * để AI tự suy ra. Gắn skill thì gửi loại + số lượng + hướng dẫn như trước; gỡ chip skill quay lại chế độ tự do.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import {
  projectStorageKey,
  selectedProjectStorageKey,
  type DesignProject,
} from "@/lib/open-design/project";
import { openDesignService } from "@/services/open-design.service";
import { useAuthStore } from "@/stores/auth.store";
import { exerciseArtifact } from "./lesson-part-fixtures";

vi.mock("@/services/open-design.service", () => ({
  openDesignService: {
    status: vi.fn().mockResolvedValue({ configured: true }),
    context: vi.fn().mockResolvedValue([]),
    generate: vi.fn(),
    save: vi.fn(),
  },
}));

import { OpenDesignWorkspace } from "./workspace";

const USER = "u-teacher";
const reply = { message: "Props là dữ liệu truyền từ cha xuống con.", artifact: null, thinking: "", steps: [], saveTarget: undefined, durationMs: 1 };
const oldProject: DesignProject = {
  id: "p1",
  title: "Tổng dãy số",
  kind: "exercise",
  versions: [{ id: "v1", artifact: exerciseArtifact, prompt: "soạn bài tập", createdAt: "2026-12-03T00:00:00Z" }],
  activeVersion: "v1",
  theme: "blue",
  documents: [],
  messages: [{ id: "m1", role: "user", text: "soạn bài tập", files: [], skills: [] }],
};

async function ask(text: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Nhắn cho AI"), text);
  await user.click(screen.getByRole("button", { name: "Gửi tin nhắn" }));
}
const lastPayload = () => vi.mocked(openDesignService.generate).mock.calls.at(-1)![0];

describe("OpenDesignWorkspace: skill là tuỳ chọn", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterAll(() => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(openDesignService.generate).mockReset().mockResolvedValue(reply);
    useAuthStore.setState({
      isAuthenticated: true,
      hasHydrated: true,
      sessionStatus: "authenticated",
      activeRole: "TEACHER",
      user: { id: USER, name: "GV", email: "gv@x.vn" } as never,
    });
  });
  afterEach(() =>
    useAuthStore.setState({ isAuthenticated: false, activeRole: null, user: null, sessionStatus: "checking" })
  );

  it("hội thoại mới không gắn skill: có nút Gắn skill, không có ô số lượng, yêu cầu không mang output/skills/count", async () => {
    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByRole("button", { name: "Gắn skill" })).toBeTruthy();
    expect(screen.queryByLabelText("Số slide")).toBeNull();
    expect(screen.queryByLabelText("Số câu hỏi")).toBeNull();

    await ask("Props trong React là gì?");
    await waitFor(() => expect(openDesignService.generate).toHaveBeenCalledTimes(1));
    const payload = lastPayload();
    expect(payload.prompt).toBe("Props trong React là gì?");
    expect(payload).not.toHaveProperty("output");
    expect(payload).not.toHaveProperty("skills");
    expect(payload).not.toHaveProperty("count");
  });

  it("gắn skill gửi loại, số lượng và hướng dẫn; gỡ chip quay lại chế độ tự do", async () => {
    renderWithQuery(<OpenDesignWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: "Gắn skill" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByText("Tạo slide"));

    expect(await screen.findByLabelText("Số slide")).toBeTruthy();
    await ask("tạo bài giảng về vòng lặp");
    await waitFor(() => expect(openDesignService.generate).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toMatchObject({
      output: "slides",
      count: 8,
      skills: [{ name: "Tạo slide" }],
    });

    fireEvent.click(await screen.findByRole("button", { name: "Gỡ skill Tạo slide" }));
    expect(screen.getByRole("button", { name: "Gắn skill" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Gắn skill" }));
    expect(screen.queryByLabelText("Số slide")).toBeNull();
    await ask("cảm ơn nhé");
    await waitFor(() => expect(openDesignService.generate).toHaveBeenCalledTimes(2));
    const payload = lastPayload();
    expect(payload).not.toHaveProperty("output");
    expect(payload).not.toHaveProperty("skills");
  });

  it("bản lưu cũ có loại nhưng chưa gắn skill vẫn mở ở chế độ tự do và gửi kèm bản nháp hiện tại", async () => {
    localStorage.setItem(projectStorageKey(USER), JSON.stringify([oldProject]));
    localStorage.setItem(selectedProjectStorageKey(USER), oldProject.id);
    renderWithQuery(<OpenDesignWorkspace />);
    expect(await screen.findByRole("button", { name: "Gắn skill" })).toBeTruthy();
    await ask("sửa test ẩn cho khó hơn");
    await waitFor(() => expect(openDesignService.generate).toHaveBeenCalledTimes(1));
    const payload = lastPayload();
    expect(payload).not.toHaveProperty("output");
    expect(payload.current).toMatchObject({ kind: "exercise" });
  });
});
