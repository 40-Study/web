/**
 * Chỉ bài lập trình trực tiếp có ô "Ngôn ngữ *" (bắt buộc). Bài tập về nhà / dự án không có trình chấm code nên không hỏi và không
 * lưu ngôn ngữ (gửi language rỗng, khai loại tự luận trong starter_code). Câu hướng dẫn chọn buổi không được nói "cột giữa".
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { createContext, useContext } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createMutate = vi.fn();

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@/stores/auth.store", () => ({ useAuthStore: () => ({ user: { id: "t1" } }) }));
vi.mock("@/hooks/queries/use-courses", () => ({
  useMyCourses: () => ({ data: [{ id: "c1", title: "Khoá 1", status: "published", isPublished: true }], isLoading: false }),
}));
vi.mock("@/hooks/queries/use-livestream-v2", () => ({
  useTeacherLivestreamsForCourse: () => ({ data: [{ id: "s1", title: "Buổi 1", status: "scheduled", class_id: "class-1" }], isLoading: false }),
}));
// Mỗi khoá một lớp quản lý được: bước "Lớp học" tự chọn sẵn lớp đó.
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({
    data: [{ id: "class-1", name: "Lớp A", course_id: "c1", can_manage: true, teacher_role: "primary" }],
    isLoading: false,
  }),
}));
vi.mock("@/hooks/queries/use-assignments", () => ({
  useAllAssignmentsByClass: () => ({ data: undefined, isLoading: false, isError: false }),
  useAssignmentsBySession: () => ({ data: undefined, isLoading: false, isError: false }),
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
// Radix Select không chạy ổn trong jsdom: thay bằng danh sách nút gọi onValueChange.
vi.mock("@/components/ui/select", () => {
  const Ctx = createContext<(v: string) => void>(() => undefined);
  return {
    Select: ({ onValueChange, children }: { onValueChange: (v: string) => void; children: React.ReactNode }) => (
      <Ctx.Provider value={onValueChange}>{children}</Ctx.Provider>
    ),
    SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => {
      const onValueChange = useContext(Ctx);
      return <button type="button" onClick={() => onValueChange(value)}>{children}</button>;
    },
  };
});

// eslint-disable-next-line import/first
import { AssignmentTreeView as TeacherAssignmentsPage } from "./assignment-tree-view";

const createButton = () => screen.getByRole("button", { name: /Tạo bài tập cho buổi học này/ }) as HTMLButtonElement;

function fillSession() {
  render(<TeacherAssignmentsPage />);
  fireEvent.click(screen.getByRole("button", { name: /Buổi 1/ }));
  fireEvent.change(screen.getByLabelText("Tên bài tập *"), { target: { value: "Bài QA5" } });
  fireEvent.change(screen.getByRole("textbox", { name: "Yêu cầu chi tiết" }), { target: { value: "Làm đủ" } });
}

describe("/teacher/assignments — chỉ bài lập trình mới có ngôn ngữ", () => {
  beforeEach(() => createMutate.mockReset());

  it("chưa chọn buổi: câu hướng dẫn không còn nói 'cột giữa'", () => {
    render(<TeacherAssignmentsPage />);
    expect(screen.getByText("Chọn một buổi học ở phía trên để xem bài tập.")).toBeTruthy();
    expect(screen.queryByText(/cột giữa/)).toBeNull();
  });

  it("bài lập trình (mặc định): nhãn có dấu *, bỏ trống ngôn ngữ thì không tạo được", () => {
    fillSession();
    fireEvent.change(screen.getByLabelText(/Ngôn ngữ/), { target: { value: "" } });

    expect(screen.getByText("Ngôn ngữ (phân cách bởi dấu phẩy) *")).toBeTruthy();
    expect(createButton().disabled).toBe(true);
  });

  it("bài lập trình: gửi đúng ngôn ngữ đã nhập, không khai loại tự luận", () => {
    fillSession();
    fireEvent.change(screen.getByLabelText(/Ngôn ngữ/), { target: { value: "python, cpp" } });
    fireEvent.click(createButton());

    const dto = createMutate.mock.calls[0][0].dto;
    expect(dto).toMatchObject({ type: "live_coding", language: ["python", "cpp"] });
    expect(dto.starter_code).toBeUndefined();
  });

  it("bài tập về nhà không phải bài code: không hỏi ngôn ngữ, gửi language rỗng và khai loại tự luận", () => {
    fillSession();
    fireEvent.click(screen.getByRole("button", { name: "Bài tập về nhà" }));

    expect(screen.queryByLabelText(/Ngôn ngữ/)).toBeNull();
    expect(createButton().disabled).toBe(false);

    fireEvent.click(createButton());
    expect(createMutate).toHaveBeenCalledTimes(1);
    const dto = createMutate.mock.calls[0][0].dto;
    expect(dto).toMatchObject({ type: "homework", language: [] });
    expect(JSON.parse(dto.starter_code)).toEqual({ type: "essay" });
  });

  it("bài tập lập trình (type homework): có ô ngôn ngữ bắt buộc, gửi đúng ngôn ngữ, không khai tự luận", () => {
    fillSession();
    fireEvent.click(screen.getByRole("button", { name: "Bài tập lập trình" }));

    expect(screen.getByText("Ngôn ngữ (phân cách bởi dấu phẩy) *")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Ngôn ngữ/), { target: { value: "" } });
    expect(createButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Ngôn ngữ/), { target: { value: "cpp" } });
    fireEvent.click(createButton());

    const dto = createMutate.mock.calls[0][0].dto;
    expect(dto).toMatchObject({ type: "homework", language: ["cpp"] });
    expect(dto.starter_code).toBeUndefined();
  });

  it("dự án cũng không hỏi ngôn ngữ", () => {
    fillSession();
    fireEvent.click(screen.getByRole("button", { name: "Dự án" }));

    expect(screen.queryByLabelText(/Ngôn ngữ/)).toBeNull();
    fireEvent.click(createButton());
    expect(createMutate.mock.calls[0][0].dto).toMatchObject({ type: "project", language: [] });
  });

  it("gửi lớp của buổi học để bài nộp có thể mở đúng sổ điểm", () => {
    fillSession();
    fireEvent.click(createButton());

    expect(createMutate.mock.calls[0][0].dto).toMatchObject({
      session_id: "s1",
      class_id: "class-1",
    });
  });

  it("đổi về bài lập trình: ô ngôn ngữ (python) và luật bắt buộc trở lại", () => {
    fillSession();
    fireEvent.click(screen.getByRole("button", { name: "Bài tập về nhà" }));
    expect(screen.queryByLabelText(/Ngôn ngữ/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lập trình trực tiếp" }));

    const language = screen.getByLabelText(/Ngôn ngữ/) as HTMLInputElement;
    expect(language.value).toBe("python");
    fireEvent.change(language, { target: { value: "" } });
    expect(createButton().disabled).toBe(true);
  });
});
