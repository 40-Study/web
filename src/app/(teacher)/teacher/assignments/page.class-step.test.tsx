/**
 * Bước chọn lớp: khoá có lớp A và B thì phải chọn lớp trước, chỉ hiện buổi của lớp đó, bài gửi đúng class_id của lớp
 * đã chọn; khoá chỉ có một lớp thì chọn sẵn; mở từ trang lớp (?courseId=&classId=) thì chọn sẵn khoá + lớp.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createMutate = vi.fn();
let params = new URLSearchParams();
let myClasses: Record<string, unknown>[] = [];
let classesError = false;
const refetchClasses = vi.fn();
const SESSIONS = [
  { id: "sa", title: "Buổi của lớp A", status: "scheduled", class_id: "cl-a", course_id: "c1" },
  { id: "sb", title: "Buổi của lớp B", status: "scheduled", class_id: "cl-b", course_id: "c1" },
];
let sessionRows = SESSIONS;
const byClassCalls: string[] = [];

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({ useSearchParams: () => params }));
vi.mock("@/stores/auth.store", () => ({ useAuthStore: () => ({ user: { id: "t1" } }) }));
vi.mock("@/hooks/queries/use-courses", () => ({
  useMyCourses: () => ({
    data: [
      { id: "c1", title: "Khoá 1", status: "published", isPublished: true },
      { id: "c2", title: "Khoá 2", status: "published", isPublished: true },
    ],
    isLoading: false,
  }),
}));
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () =>
    classesError
      ? { data: undefined, isLoading: false, isError: true, error: new Error("boom"), refetch: refetchClasses }
      : { data: myClasses, isLoading: false, isError: false, refetch: refetchClasses },
}));
vi.mock("@/hooks/queries/use-livestream-v2", () => ({
  useTeacherLivestreamsForCourse: () => ({ data: sessionRows, isLoading: false }),
}));
vi.mock("@/hooks/queries/use-assignments", () => ({
  useAssignmentsBySession: () => ({ data: undefined, isLoading: false, isError: false }),
  useAllAssignmentsByClass: (classId: string) => {
    if (classId) byClassCalls.push(classId);
    return {
      data: classId
        ? [
            { id: "h1", title: "Bài về nhà lớp", description: "", type: "homework", is_published: false },
            { id: "x1", title: "Bài của buổi", description: "", type: "live_coding", is_published: false, session_id: "sb" },
          ]
        : undefined,
      isLoading: false,
      isError: false,
    };
  },
  useCreateAssignment: () => ({ mutate: createMutate, isPending: false }),
  usePublishAssignment: () => ({ mutate: vi.fn(), isPending: false }),
  useUnpublishAssignment: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteAssignment: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/editor", () => ({
  TiptapEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <textarea aria-label="Yêu cầu chi tiết" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));

// eslint-disable-next-line import/first
import { AssignmentTreeView as TeacherAssignmentsPage } from "./assignment-tree-view";

const cls = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, name, course_id: "c1", can_manage: true, teacher_role: "primary", ...extra,
});
const TWO_CLASSES = [
  cls("cl-a", "Lớp A"),
  cls("cl-b", "Lớp B"),
  cls("cl-ro", "Lớp chỉ xem", { can_manage: false }),
  cls("cl-sub", "Lớp dạy thay chưa mở", { teacher_role: "substitute", can_manage: false, access_opens_at: "2026-12-10T08:00:00+07:00" }),
  cls("cl-other", "Lớp khoá khác", { course_id: "c2" }),
];

function fillAndCreate() {
  fireEvent.change(screen.getByLabelText("Tên bài tập *"), { target: { value: "Bài lớp" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Yêu cầu chi tiết" }), { target: { value: "Làm đủ" } });
  fireEvent.click(screen.getByRole("button", { name: /Tạo bài tập cho/ }));
}

describe("/teacher/assignments — bước chọn lớp", () => {
  beforeEach(() => {
    params = new URLSearchParams("courseId=c1");
    myClasses = TWO_CLASSES;
    classesError = false;
    sessionRows = SESSIONS;
    refetchClasses.mockReset();
    createMutate.mockReset();
    byClassCalls.length = 0;
  });

  it("chỉ liệt kê lớp quản lý được của khoá; chưa chọn lớp thì chưa có buổi nào", () => {
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Lớp A/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Lớp B/ })).toBeTruthy();
    expect(screen.queryByText("Lớp chỉ xem")).toBeNull();
    expect(screen.queryByText("Lớp dạy thay chưa mở")).toBeNull();
    expect(screen.queryByText("Lớp khoá khác")).toBeNull();
    expect(screen.getByText("Chọn lớp để xem buổi học.")).toBeTruthy();
    expect(screen.queryByText("Buổi của lớp A")).toBeNull();
  });

  it("chọn lớp B: chỉ hiện buổi của lớp B và gửi class_id = lớp B", () => {
    render(<TeacherAssignmentsPage />);
    fireEvent.click(screen.getByRole("button", { name: /Lớp B/ }));
    expect(screen.queryByText("Buổi của lớp A")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Buổi của lớp B/ }));
    expect(screen.getByTestId("assignment-target-line").textContent).toBe("Giao cho: Khoá 1 / Lớp B / Buổi của lớp B");
    fillAndCreate();
    expect(createMutate.mock.calls[0][0]).toMatchObject({ sessionId: "sb", classId: "cl-b" });
    expect(createMutate.mock.calls[0][0].dto).toMatchObject({ session_id: "sb", class_id: "cl-b" });
  });

  it("khoá chỉ có một lớp thì chọn sẵn lớp đó", () => {
    myClasses = [cls("cl-a", "Lớp A"), cls("cl-ro", "Lớp chỉ xem", { can_manage: false })];
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Lớp A/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Buổi của lớp A")).toBeTruthy();
    expect(screen.queryByText("Buổi của lớp B")).toBeNull();
  });

  it("mở từ trang lớp (?courseId=&classId=) chọn sẵn khoá và lớp", () => {
    params = new URLSearchParams("courseId=c1&classId=cl-b");
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Lớp B/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Buổi của lớp B")).toBeTruthy();
    expect(screen.queryByText("Buổi của lớp A")).toBeNull();
  });

  it("trang cha ghi lại URL (đổi tab / phạm vi) không đặt lại khoá đang chọn", () => {
    const { rerender } = render(<TeacherAssignmentsPage />);
    fireEvent.click(screen.getByRole("button", { name: /Khoá 2/ }));
    expect(screen.getByRole("button", { name: /Lớp khoá khác/ })).toBeTruthy();
    params = new URLSearchParams("courseId=c1&tab=all&view=tree&scope=org");
    rerender(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Lớp khoá khác/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Lớp A/ })).toBeNull();
  });

  it("link chỉ có ?classId= (từ chi tiết bài): suy ra khoá của lớp và chọn sẵn lớp", () => {
    params = new URLSearchParams("tab=all&view=tree&classId=cl-other");
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Lớp khoá khác/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: /Lớp A/ })).toBeNull();
  });

  it("link ?classId=&sessionId= (từ bài nháp gắn buổi): chọn sẵn cả buổi chứa bài", () => {
    params = new URLSearchParams("tab=all&view=tree&classId=cl-b&sessionId=sb");
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Buổi của lớp B/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("assignment-target-line").textContent).toBe("Giao cho: Khoá 1 / Lớp B / Buổi của lớp B");
  });

  it("sessionId không thuộc lớp thì bỏ qua, chưa chọn buổi nào", () => {
    params = new URLSearchParams("tab=all&view=tree&classId=cl-b&sessionId=sa");
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Buổi của lớp B/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("classId không thuộc khoá thì bỏ qua, không chọn sẵn lớp nào", () => {
    params = new URLSearchParams("courseId=c1&classId=cl-other");
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("button", { name: /Lớp A/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: /Lớp B/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText(/Bạn không quản lý lớp trong liên kết này/)).toBeTruthy();
  });

  it("classId không quản lý được: báo rõ, không tự chọn lớp duy nhất khác thay vào; chọn lớp thì hết báo", () => {
    params = new URLSearchParams("courseId=c1&classId=cl-ro");
    myClasses = [cls("cl-a", "Lớp A"), cls("cl-ro", "Lớp chỉ xem", { can_manage: false })];
    render(<TeacherAssignmentsPage />);
    expect(screen.getByText(/Bạn không quản lý lớp trong liên kết này/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Lớp A/ }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText("Buổi của lớp A")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Lớp A/ }));
    expect(screen.queryByText(/Bạn không quản lý lớp trong liên kết này/)).toBeNull();
    expect(screen.getByText("Buổi của lớp A")).toBeTruthy();
  });

  it("buổi đã chọn biến mất sau khi tải lại danh sách: không còn đích, nút tạo bị khoá", () => {
    const { rerender } = render(<TeacherAssignmentsPage />);
    fireEvent.click(screen.getByRole("button", { name: /Lớp B/ }));
    fireEvent.click(screen.getByRole("button", { name: /Buổi của lớp B/ }));
    fireEvent.change(screen.getByLabelText("Tên bài tập *"), { target: { value: "Bài lớp" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Yêu cầu chi tiết" }), { target: { value: "Làm đủ" } });
    const create = () => screen.getByRole("button", { name: /Tạo bài tập cho/ }) as HTMLButtonElement;
    expect(create().disabled).toBe(false);

    sessionRows = SESSIONS.filter((s) => s.id !== "sb");
    rerender(<TeacherAssignmentsPage />);
    expect(create().disabled).toBe(true);
    expect(screen.getByTestId("assignment-target-line").textContent).toBe("Giao cho: Khoá 1 / Lớp B / Chưa chọn");
    fireEvent.click(create());
    expect(createMutate).not.toHaveBeenCalled();
  });

  it("GET /classes/me lỗi: báo lỗi + Thử lại, không nói 'chưa có lớp'", () => {
    classesError = true;
    render(<TeacherAssignmentsPage />);
    expect(screen.getByRole("alert").textContent).toContain("Không thể tải dữ liệu");
    expect(screen.queryByText(/chưa có lớp nào bạn quản lý/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetchClasses).toHaveBeenCalledTimes(1);
  });

  it("không gắn buổi: giao cho cả lớp, không gửi session_id, bỏ loại lập trình trực tiếp", () => {
    render(<TeacherAssignmentsPage />);
    fireEvent.click(screen.getByRole("button", { name: /Lớp A/ }));
    fireEvent.click(screen.getByRole("button", { name: /Không gắn buổi học/ }));
    expect(byClassCalls).toContain("cl-a");
    // danh sách cả lớp chỉ giữ bài không gắn buổi
    expect(screen.getByText("Bài về nhà lớp")).toBeTruthy();
    expect(screen.queryByText("Bài của buổi")).toBeNull();
    expect(screen.getByTestId("assignment-target-line").textContent).toBe("Giao cho: Khoá 1 / Lớp A / Không gắn buổi (cả lớp)");
    fillAndCreate();
    const dto = createMutate.mock.calls[0][0].dto;
    expect(dto).toMatchObject({ class_id: "cl-a", type: "homework" });
    expect(dto.session_id).toBeUndefined();
  });
});
