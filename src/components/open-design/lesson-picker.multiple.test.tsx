import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { LessonPickerDialog } from "./lesson-picker";

vi.mock("@/services/open-design.service", () => ({
  openDesignService: { context: vi.fn() },
}));
import { openDesignService } from "@/services/open-design.service";

const outline = [
  {
    id: "c1",
    title: "Git",
    status: "published",
    sections: [
      {
        id: "s1",
        title: "Cơ bản",
        lessons: Array.from({ length: 11 }, (_, i) => ({
          id: `l${i + 1}`,
          title: `Bài ${i + 1}`,
          content_types: ["video"],
        })),
      },
    ],
  },
];
beforeEach(() => vi.mocked(openDesignService.context).mockResolvedValue(outline));

function setup(multiple = true, initialLessonIds: string[] = []) {
  const confirm = vi.fn(),
    confirmMany = vi.fn();
  renderWithQuery(
    <LessonPickerDialog
      open
      onOpenChange={vi.fn()}
      title="Chọn nguồn"
      description="Bối cảnh"
      confirmLabel="Gắn bài giảng"
      multiple={multiple}
      initialLessonIds={initialLessonIds}
      onConfirm={confirm}
      onConfirmMany={confirmMany}
    />
  );
  return { confirm, confirmMany };
}

describe("Lesson context selection", () => {
  it("keeps choices across searches, toggles off, and confirms every selected source", async () => {
    const { confirmMany } = setup();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Bài 1" }));
    fireEvent.change(screen.getByPlaceholderText("Tìm khoá học, chương hoặc bài giảng…"), {
      target: { value: "Bài 2" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Bài 2" }));
    fireEvent.change(screen.getByPlaceholderText("Tìm khoá học, chương hoặc bài giảng…"), {
      target: { value: "" },
    });
    expect(screen.getByRole("checkbox", { name: "Bài 1" }).getAttribute("aria-checked")).toBe(
      "true"
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Bài 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Gắn bài giảng (1)" }));
    expect(confirmMany).toHaveBeenCalledWith([expect.objectContaining({ id: "l2" })]);
  });

  it("enforces ten sources but allows removing one to select another", async () => {
    setup(
      true,
      Array.from({ length: 10 }, (_, i) => `l${i + 1}`)
    );
    const extra = await screen.findByRole("checkbox", { name: "Bài 11" });
    expect((extra as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Bài 1" }));
    expect((extra as HTMLButtonElement).disabled).toBe(false);
  });

  it("save mode still chooses exactly one destination", async () => {
    const { confirm, confirmMany } = setup(false);
    fireEvent.click(await screen.findByRole("radio", { name: "Bài 1" }));
    fireEvent.click(screen.getByRole("radio", { name: "Bài 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Gắn bài giảng" }));
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ id: "l2" }));
    expect(confirmMany).not.toHaveBeenCalled();
  });

  it("can remove all attached sources explicitly", async () => {
    const { confirmMany } = setup(true, ["l1"]);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Bài 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Gắn bài giảng" }));
    expect(confirmMany).toHaveBeenCalledWith([]);
  });
});

describe("LessonPickerDialog: chọn nơi lưu", () => {
  it("bài giảng của khoá đang chờ duyệt bị khoá khi chọn nơi lưu, nhưng vẫn gắn làm bối cảnh được", async () => {
    vi.mocked(openDesignService.context).mockResolvedValue([
      { ...outline[0], id: "c2", title: "Docker", status: "pending_review" },
    ]);
    const props = {
      open: true,
      onOpenChange: () => {},
      title: "Lưu vào bài giảng",
      description: "",
      confirmLabel: "Chọn bài này",
      onConfirm: () => {},
    };
    const { unmount } = renderWithQuery(<LessonPickerDialog {...props} lockReviewCourses />);
    const locked = (await screen.findByRole("radio", { name: "Bài 1" })) as HTMLButtonElement;
    expect(locked.disabled).toBe(true);
    expect(screen.getAllByText("Đang chờ duyệt").length).toBe(11);
    unmount();

    renderWithQuery(<LessonPickerDialog {...props} multiple onConfirmMany={() => {}} />);
    const context = (await screen.findByRole("checkbox", { name: "Bài 1" })) as HTMLButtonElement;
    expect(context.disabled).toBe(false);
    expect(screen.queryByText("Đang chờ duyệt")).toBeNull();
  });
});
