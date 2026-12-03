/**
 * Lưu vào bài giảng chỉ xảy ra sau khi giáo viên xác nhận: bấm "Lưu" trên thẻ đề xuất mở hộp duyệt nêu rõ nội dung
 * và bài giảng đích; "Xem lại" không ghi gì; chỉ "Xác nhận lưu" mới gọi API. Render workspace thật, mock dịch vụ mạng.
 */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
const project: DesignProject = {
  id: "p1",
  title: "Tổng dãy số",
  kind: "exercise",
  skillID: "exercise",
  versions: [{ id: "v1", artifact: exerciseArtifact, prompt: "soạn bài tập", createdAt: "2026-12-03T00:00:00Z" }],
  activeVersion: "v1",
  theme: "blue",
  documents: [],
  messages: [
    { id: "m1", role: "user", text: "soạn bài tập", files: [], skills: ["Tạo bài tập lập trình"] },
    {
      id: "m2",
      role: "assistant",
      text: "Đã soạn bài tập.",
      files: [],
      skills: [],
      hasArtifact: true,
      saveTarget: {
        lesson_id: "lesson-1",
        lesson_title: "Bài 3: vòng lặp",
        section_title: "Chương 1",
        course_id: "course-1",
        course_title: "Python cơ bản",
        reason: "",
      },
    },
  ],
};

describe("OpenDesignWorkspace: lưu vào bài giảng cần giáo viên xác nhận", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterAll(() => {
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(projectStorageKey(USER), JSON.stringify([project]));
    localStorage.setItem(selectedProjectStorageKey(USER), project.id);
    vi.mocked(openDesignService.save).mockReset();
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

  it("không ghi gì cho tới khi bấm Xác nhận lưu; hộp duyệt nêu nội dung và bài giảng đích", async () => {
    vi.mocked(openDesignService.save).mockResolvedValue({
      kind: "exercise",
      lesson_id: "lesson-1",
      lesson_title: "Bài 3: vòng lặp",
      course_id: "course-1",
      course_title: "Python cơ bản",
      content_id: "content-1",
    });
    renderWithQuery(<OpenDesignWorkspace />);
    const card = (await screen.findByText("Lưu vào bài giảng đề xuất")).closest(".od-save-card");
    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "Lưu" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Tổng dãy số · 2 test (1 ẩn)")).toBeTruthy();
    expect(within(dialog).getByText("bài tập lập trình có test chấm tự động")).toBeTruthy();
    expect(within(dialog).getByText("Python cơ bản › Bài 3: vòng lặp")).toBeTruthy();
    expect(openDesignService.save).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Xem lại" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(openDesignService.save).not.toHaveBeenCalled();

    fireEvent.click(within(card as HTMLElement).getByRole("button", { name: "Lưu" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Xác nhận lưu" })
    );
    await waitFor(() => expect(openDesignService.save).toHaveBeenCalledTimes(1));
    expect(openDesignService.save).toHaveBeenCalledWith("lesson-1", exerciseArtifact);
    expect(await screen.findByText("Đã lưu vào bài giảng")).toBeTruthy();
  }, 20_000);
});
