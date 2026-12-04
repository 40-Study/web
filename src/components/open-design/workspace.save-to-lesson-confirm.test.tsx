/**
 * Lưu vào bài giảng chỉ xảy ra sau khi giáo viên xác nhận: nút "Lưu vào bài giảng" của panel kết quả mở hộp chọn bài
 * (đã chọn sẵn bài đề xuất), rồi hộp duyệt nêu rõ nội dung và bài giảng đích; "Xem lại" không ghi gì; chỉ "Xác nhận lưu" mới gọi API. Render workspace thật, mock dịch vụ mạng.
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
import { saveDestinationState } from "./save-to-lesson-confirm-dialog";
import { stepTitle } from "./thinking-timeline";

const outlineWith = (status: string) => [
  {
    id: "course-1",
    title: "Python cơ bản",
    status,
    sections: [{ id: "s1", title: "Chương 1", lessons: [{ id: "lesson-1", title: "Bài 3: vòng lặp", content_types: [] }] }],
  },
];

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

const dialogWith = (button: string) =>
  screen.getAllByRole("dialog", { hidden: true }).find((d) => within(d).queryByRole("button", { name: button }));

/** Từ panel đang mở: bấm "Lưu vào bài giảng", chọn bài đề xuất; trả về hộp xác nhận lưu. */
async function chooseSuggestedLesson() {
  fireEvent.click(await screen.findByRole("button", { name: "Lưu vào bài giảng" }));
  const choose = await waitFor(() => {
    const picker = dialogWith("Chọn bài này");
    expect(picker).toBeTruthy();
    const button = within(picker as HTMLElement).getByRole("button", { name: "Chọn bài này" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    return button;
  });
  fireEvent.click(choose);
  return waitFor(() => {
    const confirm = dialogWith("Xác nhận lưu");
    expect(confirm).toBeTruthy();
    return confirm as HTMLElement;
  });
}

/** Mở panel từ thẻ kết quả rồi chọn bài đề xuất để lưu. */
async function startSave() {
  fireEvent.click(await screen.findByRole("button", { name: /Tổng dãy số/ }));
  return chooseSuggestedLesson();
}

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
    vi.mocked(openDesignService.context).mockResolvedValue(outlineWith("draft"));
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
    const dialog = await startSave();

    expect(within(dialog).getByText("Tổng dãy số · 2 test (1 ẩn)")).toBeTruthy();
    expect(within(dialog).getByText("bài tập lập trình có test chấm tự động")).toBeTruthy();
    expect(within(dialog).getByText("Python cơ bản › Bài 3: vòng lặp")).toBeTruthy();
    expect(openDesignService.save).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Xem lại" }));
    await waitFor(() => expect(dialogWith("Xác nhận lưu")).toBeUndefined());
    expect(openDesignService.save).not.toHaveBeenCalled();

    fireEvent.click(
      within(await chooseSuggestedLesson()).getByRole("button", { name: "Xác nhận lưu" })
    );
    await waitFor(() => expect(openDesignService.save).toHaveBeenCalledTimes(1));
    expect(openDesignService.save).toHaveBeenCalledWith("lesson-1", exerciseArtifact);
    expect(await screen.findByText("Đã lưu vào bài giảng")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Mở khoá học/ })).toBeTruthy();
    // Bản ghi lưu kèm phiên bản đã lưu, để huy hiệu chỉ hiện đúng phiên bản đó.
    const stored = JSON.parse(localStorage.getItem(projectStorageKey(USER)) ?? "[]") as DesignProject[];
    expect(stored[0].messages.find((m) => m.saved)?.saved?.version_id).toBe("v1");
  }, 20_000);

  it("khoá học đã xuất bản: hộp duyệt báo học viên thấy ngay sau khi lưu", async () => {
    vi.mocked(openDesignService.context).mockResolvedValue(outlineWith("published"));
    renderWithQuery(<OpenDesignWorkspace />);
    const dialog = await startSave();
    expect(await within(dialog).findByText(/học viên sẽ thấy nội dung ngay sau khi lưu/)).toBeTruthy();
    expect(openDesignService.save).not.toHaveBeenCalled();
  }, 20_000);

  it("ghi chú hiển thị theo trạng thái khoá học chứa bài giảng", () => {
    expect(saveDestinationState(outlineWith("published"), "lesson-1").note).toContain("ngay sau khi lưu");
    expect(saveDestinationState(outlineWith("draft"), "lesson-1").note).toContain("chưa xuất bản");
    // Chưa tải được danh sách hoặc bài giảng không có trong danh sách: không khẳng định sai trạng thái.
    expect(saveDestinationState(undefined, "lesson-1").note).toContain("nếu khoá học đã xuất bản");
    expect(saveDestinationState(outlineWith("published"), "lesson-khac").note).toContain("nếu khoá học đã xuất bản");
    // Chờ duyệt không phải "chưa xuất bản": nói rõ là không lưu được.
    const review = saveDestinationState(outlineWith("pending_review"), "lesson-1");
    expect(review.locked).toBe(true);
    expect(review.note).toContain("đang chờ duyệt, không thể lưu");
    expect(review.note).not.toContain("chưa xuất bản");
  });

  it("khoá học đang chờ duyệt: hộp duyệt báo không thể lưu và khoá nút xác nhận", async () => {
    vi.mocked(openDesignService.context).mockResolvedValue(outlineWith("pending_review"));
    renderWithQuery(<OpenDesignWorkspace />);
    const dialog = await startSave();
    expect(await within(dialog).findByText(/đang chờ duyệt, không thể lưu/)).toBeTruthy();
    const confirm = within(dialog).getByRole("button", { name: "Xác nhận lưu" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(openDesignService.save).not.toHaveBeenCalled();
  }, 20_000);

  it("hộp chọn bài hiện lý do AI đề xuất bài giảng đã chọn sẵn; không có lý do thì không có dòng phụ", async () => {
    const withReason = {
      ...project,
      messages: project.messages.map((m) =>
        m.id === "m2" ? { ...m, saveTarget: { ...m.saveTarget!, reason: "Bài này dạy vòng lặp" } } : m
      ),
    };
    localStorage.setItem(projectStorageKey(USER), JSON.stringify([withReason]));
    renderWithQuery(<OpenDesignWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: /Tổng dãy số/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Lưu vào bài giảng" }));
    expect(await screen.findByText("Gợi ý của AI: Bài 3: vòng lặp · Bài này dạy vòng lặp")).toBeTruthy();
  }, 20_000);

  it("không có lý do đề xuất: hộp chọn bài không có dòng gợi ý của AI", async () => {
    renderWithQuery(<OpenDesignWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: /Tổng dãy số/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Lưu vào bài giảng" }));
    await waitFor(() => expect(dialogWith("Chọn bài này")).toBeTruthy());
    expect(screen.queryByText(/Gợi ý của AI/)).toBeNull();
  }, 20_000);

  it("một câu trả lời chỉ có thẻ kết quả: không còn thẻ đề xuất lưu vào bài giảng trong hội thoại", async () => {
    renderWithQuery(<OpenDesignWorkspace />);
    await screen.findByRole("button", { name: /Tổng dãy số/ });
    expect(screen.queryByText("Lưu vào bài giảng đề xuất")).toBeNull();
    expect(screen.queryByText("Đưa bản nháp vào bài giảng")).toBeNull();
    expect(screen.queryByRole("button", { name: "Chọn bài giảng" })).toBeNull();
    expect(document.querySelector("[data-save-card]")).toBeNull();
  });

  it("lưu thất bại: lỗi của backend hiện ngay trong hộp duyệt, hộp vẫn mở để thử lại", async () => {
    vi.mocked(openDesignService.save).mockRejectedValue(
      new Error("Khoá học đang chờ duyệt nên chưa thể lưu thêm nội dung.")
    );
    renderWithQuery(<OpenDesignWorkspace />);
    const dialog = await startSave();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận lưu" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("đang chờ duyệt nên chưa thể lưu");
    expect((within(dialog).getByRole("button", { name: "Xác nhận lưu" }) as HTMLButtonElement).disabled).toBe(false);
    // Đóng rồi mở lại: lỗi cũ không còn.
    fireEvent.click(within(dialog).getByRole("button", { name: "Xem lại" }));
    await waitFor(() => expect(dialogWith("Xác nhận lưu")).toBeUndefined());
    expect(within(await chooseSuggestedLesson()).queryByRole("alert")).toBeNull();
  }, 20_000);

  it("dòng thời gian không bao giờ hiện tên kỹ thuật của công cụ", () => {
    expect(stepTitle({ title: "Soạn dàn ý bài học" })).toBe("Soạn dàn ý bài học");
    for (const raw of ["Dùng công cụ get_course_outline", "Dùng công cụ", "validate_artifact_schema", "", undefined])
      expect(stepTitle({ title: raw as string })).toBe("Đang xử lý");
  });

  it("quản trị viên lưu được như giáo viên nhưng không có lối vào trang sửa khoá học của khu giảng viên", async () => {
    useAuthStore.setState({ activeRole: "SYSTEM_ADMIN" });
    vi.mocked(openDesignService.save).mockResolvedValue({
      kind: "exercise",
      lesson_id: "lesson-1",
      lesson_title: "Bài 3: vòng lặp",
      course_id: "course-1",
      course_title: "Python cơ bản",
      content_id: "content-1",
    });
    renderWithQuery(<OpenDesignWorkspace />);
    fireEvent.click(within(await startSave()).getByRole("button", { name: "Xác nhận lưu" }));
    await waitFor(() => expect(openDesignService.save).toHaveBeenCalledWith("lesson-1", exerciseArtifact));
    expect(await screen.findByText("Đã lưu vào bài giảng")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Mở khoá học/ })).toBeNull();
  }, 20_000);
});
