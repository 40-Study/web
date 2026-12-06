/**
 * Trang khoá học + chọn lớp (contract class-selection, Web mục 1 và 6): mục "Lớp học & lịch học" nuôi sidebar
 * (bắt chọn khi còn lớp trống) và đăng ký miễn phí gửi kèm lớp đã chọn; backend không có endpoint thì không có gì thay đổi.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOpenClass } from "@/test/open-class-fixture";

const state = vi.hoisted(() => ({
  classes: null as unknown,
  loading: false,
  my: undefined as unknown,
  enrolled: false,
  role: "STUDENT",
}));
const mutateAsync = vi.hoisted(() => vi.fn());
const sidebar = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: "toan-9" }),
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (s: { isAuthenticated: boolean; activeRole: string }) => unknown) =>
    select({ isAuthenticated: true, activeRole: state.role }),
}));
vi.mock("@/hooks/use-courses", () => ({
  useCourseBySlug: () => ({ isLoading: false, error: null, data: { id: "c1", slug: "toan-9", title: "Toán 9", price: 0, sections: [], deliveryMode: "cohort" } }),
  useEnrolledCourses: () => ({ data: state.enrolled ? [{ id: "c1", slug: "toan-9", progress: 0 }] : [], isLoading: false }),
  useEnrollCourse: () => ({ mutateAsync }),
}));
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClasses: () => ({ data: state.classes, isLoading: state.loading, isError: false, error: null, refetch: vi.fn() }),
  useMyClass: () => ({ data: state.my }),
}));
vi.mock("@/hooks/queries/use-reviews", () => ({ useCourseReviews: () => ({ data: undefined }) }));
vi.mock("@/components/course/course-detail-header", () => ({ CourseDetailHeader: () => null }));
vi.mock("@/components/course/course-detail-content", () => ({ CourseDetailContent: () => null }));
vi.mock("@/components/course/course-detail-sidebar", () => ({
  CourseDetailSidebar: (props: { onEnroll: () => void; classSelection?: unknown }) => {
    sidebar(props.classSelection);
    return <button onClick={props.onEnroll}>enroll</button>;
  },
}));

import CourseDetailPage from "./page";

const classes = [makeOpenClass({ id: "k1", name: "Lớp tối" }), makeOpenClass({ id: "k2", name: "Lớp đầy", is_full: true, seats_left: 0 })];
const lastSelection = () => sidebar.mock.calls.at(-1)?.[0];

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue({});
  sidebar.mockReset();
  state.classes = classes;
  state.loading = false;
  state.my = undefined;
  state.enrolled = false;
  state.role = "STUDENT";
});

describe("CourseDetailPage — chọn lớp", () => {
  it("hiện mục lớp và báo sidebar 'bắt chọn' khi chưa chọn", () => {
    render(<CourseDetailPage />);
    expect(screen.getByRole("heading", { name: "Lớp học & lịch học" })).toBeTruthy();
    expect(lastSelection()).toEqual({ classId: null, className: undefined, required: true, pending: false, intakeOnly: false });
  });

  it("chọn một lớp -> sidebar nhận classId + tên lớp", () => {
    render(<CourseDetailPage />);
    fireEvent.click(screen.getByRole("radio", { name: /Lớp tối/ }));
    expect(lastSelection()).toEqual({
      classId: "k1",
      className: "Lớp tối",
      openClass: expect.objectContaining({ id: "k1", name: "Lớp tối" }),
      required: true,
      pending: false,
      intakeOnly: false,
    });
  });

  it("đăng ký miễn phí gửi kèm lớp đã chọn", async () => {
    render(<CourseDetailPage />);
    fireEvent.click(screen.getByRole("radio", { name: /Lớp tối/ }));
    fireEvent.click(screen.getByText("enroll"));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ courseId: "c1", classId: "k1" }));
  });

  it("khoá theo lớp mà mọi lớp đã đủ chỗ: không bán (intakeOnly), đăng ký không chạy", async () => {
    state.classes = [makeOpenClass({ is_full: true, seats_left: 0 })];
    render(<CourseDetailPage />);
    expect(lastSelection()).toMatchObject({ required: false, intakeOnly: true });
    fireEvent.click(screen.getByText("enroll"));
    await new Promise((r) => setTimeout(r, 20));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("backend chưa có endpoint (null): không có mục lớp, không bắt chọn", () => {
    state.classes = null;
    render(<CourseDetailPage />);
    expect(screen.queryByRole("heading", { name: "Lớp học & lịch học" })).toBeNull();
    expect(lastSelection()).toMatchObject({ classId: null, required: false });
  });

  it("danh sách lớp còn đang tải: sidebar nhận `pending`, và đăng ký không chạy (không ghi danh không lớp)", () => {
    state.classes = undefined;
    state.loading = true;
    render(<CourseDetailPage />);
    expect(lastSelection()).toMatchObject({ pending: true });
    fireEvent.click(screen.getByText("enroll"));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("còn lớp trống mà chưa chọn: đăng ký không chạy (lớp bảo vệ thứ hai ngoài nút bị khoá)", () => {
    render(<CourseDetailPage />);
    fireEvent.click(screen.getByText("enroll"));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("đã ghi danh: 'Lớp của bạn' thay cho radio, không bắt chọn", () => {
    state.my = { supported: true, myClass: { class_id: "k1", class_name: "Lớp tối", status: "active", is_ended: false } };
    state.enrolled = true;
    state.classes = [makeOpenClass({ id: "k1", name: "Lớp tối", is_member: true })];
    render(<CourseDetailPage />);
    expect(screen.getByRole("status").textContent).toContain("Lớp của bạn: Lớp tối");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(lastSelection()).toMatchObject({ required: false });
  });
});
