/**
 * Sửa thông tin bài học (tên, mô tả, thời lượng, xem trước, bắt buộc): dòng bài học trước đây chỉ có kéo/mở rộng/xoá.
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
vi.mock("@/hooks/queries/use-sections", () => ({
  useSections: () => ({
    data: [
      { id: "sec-1", title: "Chương 1", display_order: 0, lessons: [{ id: "l1", section_id: "sec-1", title: "Bài 1.1", description: "Mô tả cũ", duration_minutes: 15, is_preview: false, is_mandatory: true }, { id: "l2", section_id: "sec-1", title: "Bài 1.2" }] },
      { id: "sec-2", title: "Chương 2", display_order: 1, lessons: [{ id: "l3", title: "Bài 2.1" }] },
      { id: "sec-3", title: "Chương 3", display_order: 2, lessons: [] },
    ],
    isLoading: false,
  }),
  sectionKeys: { byCourse: (id: string) => ["sections", id] },
  useCreateSection: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReorderSections: () => ({ mutate: vi.fn() }),
  useDeleteSection: () => ({ mutate: vi.fn() }),
}));
// Hook tải bài theo từng chương: nếu trang còn gọi nó thì test này phải đỏ.
const useLessonsSpy = vi.fn((..._args: unknown[]) => ({ data: [], isLoading: true }));
const updateLessonMutate = vi.fn();
vi.mock("@/hooks/queries/use-lessons", () => ({
  useLessons: (...args: unknown[]) => useLessonsSpy(...args),
  lessonKeys: { bySection: (c: string, s: string) => ["lessons", "section", c, s] },
  useCreateLesson: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReorderLessons: () => ({ mutate: vi.fn() }),
  useDeleteLesson: () => ({ mutate: vi.fn() }),
  useUpdateLesson: () => ({ mutate: updateLessonMutate, isPending: false }),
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

describe("/teacher/courses/[id] — sửa bài học", () => {
  beforeEach(() => updateLessonMutate.mockClear());

  it("nút Sửa ở dòng bài học mở hộp thoại điền sẵn và lưu đủ 5 trường qua PUT bài học", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa bài học" })[0]);
    const dialog = screen.getByRole("dialog");
    expect((within(dialog).getByLabelText("Tên bài học *") as HTMLInputElement).value).toBe("Bài 1.1");
    expect((within(dialog).getByLabelText("Mô tả") as HTMLTextAreaElement).value).toBe("Mô tả cũ");
    expect((within(dialog).getByLabelText("Thời lượng (phút)") as HTMLInputElement).value).toBe("15");

    fireEvent.change(within(dialog).getByLabelText("Tên bài học *"), { target: { value: "Bài 1.1 mới" } });
    fireEvent.change(within(dialog).getByLabelText("Mô tả"), { target: { value: "Mô tả mới" } });
    fireEvent.change(within(dialog).getByLabelText("Thời lượng (phút)"), { target: { value: "45" } });
    fireEvent.click(within(dialog).getByRole("switch", { name: "Cho xem trước" }));
    fireEvent.click(within(dialog).getByRole("switch", { name: "Bắt buộc" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(updateLessonMutate).toHaveBeenCalledTimes(1);
    expect(updateLessonMutate.mock.calls[0][0]).toEqual({
      id: "l1",
      data: { title: "Bài 1.1 mới", description: "Mô tả mới", duration_minutes: 45, is_preview: true, is_mandatory: false },
    });
  });

  it("bài không khai báo is_mandatory được coi là bắt buộc", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa bài học" })[1]);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("switch", { name: "Bắt buộc" }).getAttribute("aria-checked")).toBe("true");
    expect(within(dialog).getByRole("switch", { name: "Cho xem trước" }).getAttribute("aria-checked")).toBe("false");
  });

  it("thời lượng sai (âm, thập phân, quá 1440): báo lỗi, khoá nút Lưu, không gọi API", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa bài học" })[0]);
    const dialog = screen.getByRole("dialog");
    for (const bad of ["-5", "2.5", "1441"]) {
      fireEvent.change(within(dialog).getByLabelText("Thời lượng (phút)"), { target: { value: bad } });
      expect((within(dialog).getByRole("button", { name: "Lưu" }) as HTMLButtonElement).disabled).toBe(true);
      expect(within(dialog).getByRole("alert").textContent).toContain("0 đến 1440");
    }
    expect(updateLessonMutate).not.toHaveBeenCalled();
  });

  it("xoá trắng thời lượng gửi 0 phút", () => {
    render(<TeacherCourseDetailPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "Sửa bài học" })[0]);
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Thời lượng (phút)"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));

    expect(updateLessonMutate.mock.calls[0][0].data.duration_minutes).toBe(0);
  });
});
