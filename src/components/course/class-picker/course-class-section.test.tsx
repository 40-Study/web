import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOpenClass } from "@/test/open-class-fixture";
import type { OpenClass } from "@/services/open-class.service";

const state = vi.hoisted(() => ({
  data: undefined as unknown,
  isLoading: false,
  isError: false,
  role: "STUDENT",
}));
const refetch = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClasses: () => ({ data: state.data, isLoading: state.isLoading, isError: state.isError, error: null, refetch }),
}));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (s: { activeRole: string }) => unknown) => select({ activeRole: state.role }),
}));

import { CourseClassSection } from "./course-class-section";
import { useCourseClassPick } from "./use-course-class-pick";

/** Dựng section + lộ kết quả hook để kiểm `classId`/`required`. */
function Harness({ isEnrolled = false }: { isEnrolled?: boolean }) {
  const pick = useCourseClassPick("c1", isEnrolled);
  return (
    <>
      <span data-testid="pick">{JSON.stringify({ classId: pick.classId, required: pick.required, visible: pick.visible })}</span>
      {pick.visible && <CourseClassSection pick={pick} />}
    </>
  );
}
const pickState = () => JSON.parse(screen.getByTestId("pick").textContent ?? "{}");

const classes: OpenClass[] = [
  makeOpenClass({ id: "k1", name: "Lớp tối" }),
  makeOpenClass({ id: "k2", name: "Lớp sáng", is_full: true, seats_left: 0 }),
  makeOpenClass({ id: "k3", name: "Lớp tự do", max_students: null, seats_left: null }),
];

beforeEach(() => {
  state.data = classes;
  state.isLoading = false;
  state.isError = false;
  state.role = "STUDENT";
  refetch.mockReset();
});

describe("CourseClassSection — chưa ghi danh", () => {
  it("hiện tên, ngày, lịch, buổi gần nhất, giáo viên và số chỗ của lớp", () => {
    render(<Harness />);
    expect(screen.getByRole("heading", { name: "Lớp học & lịch học" })).toBeTruthy();
    expect(screen.getAllByText("Thứ 2, 19:00–21:00 · Phòng A1", { exact: false }).length).toBe(3);
    expect(screen.getAllByText("Cô Lan").length).toBeGreaterThan(0);
    expect(screen.getByText("Còn 18 chỗ")).toBeTruthy();
    expect(screen.getByText("Không giới hạn")).toBeTruthy();
    expect(screen.getByText("Đã đủ chỗ")).toBeTruthy();
    expect(screen.getAllByText(/Thứ 4, 02\/12\/2026 · 19:00–21:00/).length).toBeGreaterThan(0);
  });

  it("là radio group có tên; lớp đã đủ chỗ bị khoá", () => {
    render(<Harness />);
    expect(screen.getByRole("radiogroup")).toBeTruthy();
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios).toHaveLength(3);
    expect(radios.find((r) => r.value === "k2")?.disabled).toBe(true);
    expect(radios.find((r) => r.value === "k1")?.disabled).toBe(false);
  });

  it("bắt chọn khi còn lớp trống; chọn một lớp thì classId được ghi nhận", () => {
    render(<Harness />);
    expect(pickState()).toMatchObject({ required: true, classId: null });
    fireEvent.click(screen.getByRole("radio", { name: /Lớp tối/ }));
    expect(pickState()).toMatchObject({ required: true, classId: "k1" });
  });

  it("lớp đang chọn vừa hết chỗ ở lần tải sau -> lựa chọn tự bỏ, không giữ id cũ", () => {
    const { rerender } = render(<Harness />);
    fireEvent.click(screen.getByRole("radio", { name: /Lớp tối/ }));
    state.data = [makeOpenClass({ id: "k1", name: "Lớp tối", is_full: true, seats_left: 0 })];
    rerender(<Harness />);
    expect(pickState().classId).toBeNull();
  });

  it("mọi lớp đã đủ chỗ: không bắt chọn, có câu báo giáo viên sẽ xếp lớp", () => {
    state.data = [makeOpenClass({ is_full: true, seats_left: 0 })];
    render(<Harness />);
    expect(pickState().required).toBe(false);
    expect(screen.getByText(/Giáo viên sẽ xếp lớp cho bạn sau khi đăng ký/)).toBeTruthy();
  });

  it("chưa có lớp nào: không bắt chọn, ghi chú 'Giáo viên sẽ xếp lớp sau khi bạn đăng ký'", () => {
    state.data = [];
    render(<Harness />);
    expect(pickState()).toMatchObject({ required: false, visible: true });
    expect(screen.getByText("Giáo viên sẽ xếp lớp sau khi bạn đăng ký.")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("backend chưa có endpoint (null): ẩn cả mục, không bắt chọn", () => {
    state.data = null;
    render(<Harness />);
    expect(pickState()).toMatchObject({ required: false, visible: false });
    expect(screen.queryByRole("heading", { name: "Lớp học & lịch học" })).toBeNull();
  });

  it("lỗi tải khi chưa có dữ liệu: hộp lỗi có 'Thử lại', KHÔNG bắt chọn", () => {
    state.data = undefined;
    state.isError = true;
    render(<Harness />);
    expect(pickState().required).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("CourseClassSection — đã ghi danh / phụ huynh", () => {
  it("đã ghi danh và là thành viên một lớp: hiện 'Lớp của bạn', không còn radio, không bắt chọn", () => {
    state.data = [makeOpenClass({ id: "k1", name: "Lớp tối", is_member: true }), makeOpenClass({ id: "k3", name: "Lớp khác" })];
    render(<Harness isEnrolled />);
    expect(screen.getByRole("status").textContent).toContain("Lớp của bạn: Lớp tối");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(pickState().required).toBe(false);
  });

  it("đã ghi danh nhưng chưa vào lớp nào: 'Đang chờ giáo viên xếp lớp'", () => {
    render(<Harness isEnrolled />);
    expect(screen.getByRole("status").textContent).toBe("Đang chờ giáo viên xếp lớp");
  });

  it("đã ghi danh và khoá không có lớp mở: ẩn mục", () => {
    state.data = [];
    render(<Harness isEnrolled />);
    expect(pickState().visible).toBe(false);
  });

  it("phụ huynh: chỉ xem lớp, không radio, không bắt chọn, không có dòng 'Lớp của bạn'", () => {
    state.role = "PARENT";
    render(<Harness />);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(pickState().required).toBe(false);
    expect(screen.getByText("Lớp tối")).toBeTruthy();
  });
});
