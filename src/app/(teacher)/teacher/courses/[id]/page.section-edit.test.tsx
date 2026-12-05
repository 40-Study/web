/**
 * Sửa tên/mô tả chương: header chương trước đây chỉ có nút kéo và xoá (Discord bug "Không sửa được tên chương").
 */

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "11111111-1111-4111-8111-111111111111" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn(), getQueryData: vi.fn(), refetchQueries: vi.fn() }),
}));
const OWNER_ID = "teacher-owner-uuid";
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { user?: { id: string }; activeRole?: string }) => unknown) =>
    selector({ user: { id: OWNER_ID }, activeRole: "TEACHER" }),
}));
vi.mock("@/hooks/queries/use-courses", () => ({
  useCourse: () => ({ data: { id: "c1", title: "Khoá test", instructor_id: OWNER_ID, status: "draft" }, isLoading: false }),
  useUpdateCourse: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/queries/use-course-approval", () => ({
  useSubmitCourseReview: () => ({ mutate: vi.fn(), isPending: false }),
  useWithdrawCourseReview: () => ({ mutate: vi.fn(), isPending: false }),
}));
const updateSectionMutate = vi.fn();
vi.mock("@/hooks/queries/use-sections", () => ({
  useSections: () => ({
    data: [
      { id: "sec-1", title: "Chương 1", description: "Mô tả cũ", display_order: 0, lessons: [{ id: "l1", title: "Bài 1.1" }, { id: "l2", title: "Bài 1.2" }] },
      { id: "sec-2", title: "Chương 2", display_order: 1, lessons: [{ id: "l3", title: "Bài 2.1" }] },
      { id: "sec-3", title: "Chương 3", display_order: 2, lessons: [] },
    ],
    isLoading: false,
  }),
  sectionKeys: { byCourse: (id: string) => ["sections", id] },
  useCreateSection: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReorderSections: () => ({ mutate: vi.fn() }),
  useDeleteSection: () => ({ mutate: vi.fn() }),
  useUpdateSection: () => ({ mutate: updateSectionMutate, isPending: false }),
}));
// Hook tải bài theo từng chương: nếu trang còn gọi nó thì test này phải đỏ.
const useLessonsSpy = vi.fn((..._args: unknown[]) => ({ data: [], isLoading: true }));
vi.mock("@/hooks/queries/use-lessons", () => ({
  useLessons: (...args: unknown[]) => useLessonsSpy(...args),
  lessonKeys: { bySection: (c: string, s: string) => ["lessons", "section", c, s] },
  useCreateLesson: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReorderLessons: () => ({ mutate: vi.fn() }),
  useDeleteLesson: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/hooks/queries/use-lesson-content", () => ({
  useLessonContents: () => ({ data: [], isLoading: false }),
  useCreateLessonContent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteLessonContent: () => ({ mutate: vi.fn() }),
  lessonContentKeys: { contents: (id: string) => ["lesson-content", "contents", id] },
}));
vi.mock("@/hooks/queries/use-live-sessions", () => ({ useCreateLiveSession: () => ({ mutateAsync: vi.fn(), isPending: false }) }));
vi.mock("@/hooks/queries/use-classes", () => ({
  useClasses: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("@/components/teacher/add-content-modal", () => ({ AddContentModal: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

// eslint-disable-next-line import/first
import TeacherCourseDetailPage from "./page";

describe("/teacher/courses/[id] — sửa chương", () => {
  beforeEach(() => updateSectionMutate.mockClear());

  it("nút Sửa ở header chương mở hộp thoại điền sẵn tên + mô tả và lưu bằng PUT chương", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa chương" })[0]);
    const dialog = screen.getByRole("dialog");
    const title = within(dialog).getByLabelText("Tên chương *") as HTMLInputElement;
    expect(title.value).toBe("Chương 1");
    expect((within(dialog).getByLabelText("Mô tả") as HTMLTextAreaElement).value).toBe("Mô tả cũ");

    fireEvent.change(title, { target: { value: "  Chương 1: Giới thiệu  " } });
    fireEvent.change(within(dialog).getByLabelText("Mô tả"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(updateSectionMutate).toHaveBeenCalledTimes(1);
    expect(updateSectionMutate.mock.calls[0][0]).toEqual({
      id: "sec-1",
      data: { title: "Chương 1: Giới thiệu", description: "" },
    });
  });

  it("tên dưới 2 ký tự: khoá nút Lưu và không gọi API", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa chương" })[1]);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Tên chương *"), { target: { value: " a " } });

    expect((within(dialog).getByRole("button", { name: "Lưu" }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialog).getByRole("alert").textContent).toContain("tối thiểu 2 ký tự");
    expect(updateSectionMutate).not.toHaveBeenCalled();
  });

  it("Huỷ đóng hộp thoại mà không lưu", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa chương" })[0]);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Huỷ" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(updateSectionMutate).not.toHaveBeenCalled();
  });
});
