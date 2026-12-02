/**
 * Trang khoá học + hình thức học (contract course-delivery-mode, Web mục 2, 5 và 6):
 * - khoá tự học chưa có lớp: ẨN mục "Lớp học & lịch học", bán như cũ;
 * - khoá học theo lớp chưa có lớp mở còn chỗ: sidebar nhận `intakeOnly`, đăng ký miễn phí không chạy;
 * - khoá học theo lớp có lớp: bán như cũ; thiếu `delivery_mode` (backend cũ) = tự học.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOpenClass } from "@/test/open-class-fixture";

const state = vi.hoisted(() => ({
  classes: [] as unknown,
  mode: undefined as string | undefined,
  enrolled: false,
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
    select({ isAuthenticated: true, activeRole: "STUDENT" }),
}));
vi.mock("@/hooks/use-courses", () => ({
  useCourseBySlug: () => ({
    isLoading: false,
    error: null,
    data: { id: "c1", slug: "toan-9", title: "Toán 9", price: 0, sections: [], deliveryMode: state.mode },
  }),
  useEnrolledCourses: () => ({ data: state.enrolled ? [{ id: "c1", slug: "toan-9", progress: 0 }] : [], isLoading: false }),
  useEnrollCourse: () => ({ mutateAsync }),
}));
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClasses: () => ({ data: state.classes, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  useMyClass: () => ({ data: undefined }),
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

const HEADING = { name: "Lớp học & lịch học" };
const lastSelection = () => sidebar.mock.calls.at(-1)?.[0];

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue({});
  sidebar.mockReset();
  state.classes = [];
  state.mode = undefined;
  state.enrolled = false;
});

describe("CourseDetailPage — khoá tự học", () => {
  it("chưa có lớp mở: không có mục 'Lớp học & lịch học', không có ghi chú xếp lớp, đăng ký miễn phí chạy như cũ", () => {
    state.mode = "self_paced";
    render(<CourseDetailPage />);
    expect(screen.queryByRole("heading", HEADING)).toBeNull();
    expect(screen.queryByText(/xếp lớp/)).toBeNull();
    expect(lastSelection()).toMatchObject({ required: false, intakeOnly: false });
    fireEvent.click(screen.getByText("enroll"));
    expect(mutateAsync).toHaveBeenCalledWith("c1");
  });

  it("API vẫn trả lớp mở: khoá tự học không có lớp, không mục lớp, không bắt chọn, ghi danh thẳng", () => {
    state.mode = "self_paced";
    state.classes = [makeOpenClass({ id: "k1", name: "Lớp tối" })];
    render(<CourseDetailPage />);
    expect(screen.queryByRole("heading", HEADING)).toBeNull();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(lastSelection()).toMatchObject({ required: false, pending: false, intakeOnly: false });
    fireEvent.click(screen.getByText("enroll"));
    expect(mutateAsync).toHaveBeenCalledWith("c1");
  });

  it("thiếu delivery_mode (backend cũ) = tự học: ẩn mục lớp khi chưa có lớp, không chặn bán", () => {
    state.mode = undefined;
    render(<CourseDetailPage />);
    expect(screen.queryByRole("heading", HEADING)).toBeNull();
    expect(lastSelection()).toMatchObject({ intakeOnly: false });
  });
});

describe("CourseDetailPage — khoá học theo lớp", () => {
  it("chưa có lớp: sidebar nhận intakeOnly, mục lớp ghi 'chưa mở lớp', đăng ký miễn phí KHÔNG chạy", () => {
    state.mode = "cohort";
    render(<CourseDetailPage />);
    expect(lastSelection()).toMatchObject({ required: false, intakeOnly: true });
    expect(screen.getByRole("heading", HEADING)).toBeTruthy();
    expect(screen.getByText("Khoá học chưa mở lớp.")).toBeTruthy();
    fireEvent.click(screen.getByText("enroll"));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("mọi lớp đã đủ chỗ: cũng intakeOnly", () => {
    state.mode = "cohort";
    state.classes = [makeOpenClass({ is_full: true, seats_left: 0 })];
    render(<CourseDetailPage />);
    expect(lastSelection()).toMatchObject({ intakeOnly: true });
  });

  it("có lớp còn chỗ: bán như cũ (bắt chọn lớp), không intakeOnly", () => {
    state.mode = "cohort";
    state.classes = [makeOpenClass({ id: "k1", name: "Lớp tối" })];
    render(<CourseDetailPage />);
    expect(lastSelection()).toMatchObject({ required: true, intakeOnly: false });
    fireEvent.click(screen.getByRole("radio", { name: /Lớp tối/ }));
    fireEvent.click(screen.getByText("enroll"));
    expect(mutateAsync).toHaveBeenCalledWith({ courseId: "c1", classId: "k1" });
  });

  it("học viên đã ghi danh: không bao giờ intakeOnly", () => {
    state.mode = "cohort";
    state.enrolled = true;
    render(<CourseDetailPage />);
    expect(lastSelection()).toMatchObject({ intakeOnly: false });
  });
});
