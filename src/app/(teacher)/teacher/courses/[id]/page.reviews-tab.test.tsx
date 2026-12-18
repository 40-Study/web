import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "course-1" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

const OWNER_ID = "teacher-owner-uuid";
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (selector: (s: { user?: { id: string }; activeRole?: string }) => unknown) =>
    selector({ user: { id: OWNER_ID }, activeRole: "TEACHER" }),
}));

let mockCourse: Record<string, unknown> | undefined;
const mockUpdateCourse = vi.fn();
const mockSubmitReview = vi.fn();
const mockWithdrawReview = vi.fn();
// Mặc định khoá có 1 chương / 1 bài: khoá rỗng bị khoá nút gửi duyệt (D2), xem test riêng bên dưới.
const ONE_LESSON_SECTIONS = [{ id: "sec-1", title: "QA-Chuong 1", order: 1, lessons: [{ id: "les-1", title: "QA-Bai 1", order: 1 }] }];
let mockSections: unknown[] = ONE_LESSON_SECTIONS;

vi.mock("@/hooks/queries/use-courses", () => ({
  useCourse: () => ({ data: mockCourse, isLoading: false }),
  useUpdateCourse: () => ({ mutate: mockUpdateCourse, isPending: false }),
}));

vi.mock("@/hooks/queries/use-course-approval", () => ({
  useSubmitCourseReview: () => ({ mutate: mockSubmitReview, isPending: false }),
  useWithdrawCourseReview: () => ({ mutate: mockWithdrawReview, isPending: false }),
}));

vi.mock("@/hooks/queries/use-sections", () => ({
  useSections: () => ({ data: mockSections, isLoading: false }),
  sectionKeys: { byCourse: (id: string) => ["sections", id] },
  useCreateSection: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReorderSections: () => ({ mutate: vi.fn() }),
  useDeleteSection: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/hooks/queries/use-lessons", () => ({
  useLessons: () => ({ data: [{ id: "les-1", title: "QA-Bai 1", order: 1 }], isLoading: false }),
  useCreateLesson: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReorderLessons: () => ({ mutate: vi.fn() }),
  useDeleteLesson: () => ({ mutate: vi.fn() }),
}));

// 1 nội dung trong bài: test W4b/W4c mở bài ra để kiểm nút sửa/xoá/thêm nội dung.
const ONE_CONTENT = [{ id: "ct-1", lesson_id: "les-1", title: "QA-Noi dung 1", type: "document", order: 1 }];
vi.mock("@/hooks/queries/use-lesson-content", () => ({
  useLessonContents: () => ({ data: ONE_CONTENT, isLoading: false }),
  useCreateLessonContent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteLessonContent: () => ({ mutate: vi.fn() }),
  lessonContentKeys: { contents: (id: string) => ["lesson-content", id] },
}));

vi.mock("@/hooks/queries/use-live-sessions", () => ({
  useCreateLiveSession: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/queries/use-classes", () => ({
  useClasses: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
}));

vi.mock("@/components/teacher/add-content-modal", () => ({
  AddContentModal: () => null,
}));

vi.mock("./_components/course-reviews-tab", () => ({
  CourseReviewsTab: ({ courseId }: { courseId: string }) => <div data-testid="reviews-tab">{courseId}</div>,
}));

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// eslint-disable-next-line import/first
import TeacherCourseDetailPage from "./page";

describe("/teacher/courses/[id] — tab Đánh giá", () => {
  it("mặc định ở tab Nội dung; bấm 'Đánh giá' mở danh sách đánh giá của đúng khoá", () => {
    mockCourse = { id: "course-1", title: "Khoá test", instructor_id: OWNER_ID, status: "published" };
    render(<TeacherCourseDetailPage />);

    expect(screen.getByText("QA-Chuong 1")).toBeInTheDocument();
    expect(screen.queryByTestId("reviews-tab")).toBeNull();

    const tab = screen.getByRole("tab", { name: "Đánh giá" });
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);

    expect(screen.getByTestId("reviews-tab")).toHaveTextContent("course-1");
    expect(screen.queryByText("QA-Chuong 1")).toBeNull();
  });
});
