import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOpenClass } from "@/test/open-class-fixture";
import type { OpenClass } from "@/services/open-class.service";
import type { DeliveryMode } from "@/lib/course-delivery-mode";

const state = vi.hoisted(() => ({
  data: undefined as unknown,
  isLoading: false,
  isError: false,
  role: "STUDENT",
  my: undefined as unknown,
}));
const refetch = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClasses: () => ({ data: state.data, isLoading: state.isLoading, isError: state.isError, error: null, refetch }),
  useMyClass: () => ({ data: state.my }),
}));
vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (s: { activeRole: string }) => unknown) => select({ activeRole: state.role }),
}));

import { CourseClassSection } from "./course-class-section";
import { useCourseClassPick } from "./use-course-class-pick";

/** Dựng section + lộ kết quả hook để kiểm `classId`/`required`. */
/** Mặc định khoá học theo lớp (chỉ khoá này có lớp); `legacy` = không truyền hình thức học (backend cũ). */
function Harness({ isEnrolled = false, mode = "cohort", legacy = false }: { isEnrolled?: boolean; mode?: DeliveryMode; legacy?: boolean }) {
  const pick = useCourseClassPick("c1", isEnrolled, legacy ? undefined : mode);
  return (
    <>
      <span data-testid="pick">{JSON.stringify({ classId: pick.classId, required: pick.required, visible: pick.visible, pending: pick.pending, loadFailed: pick.loadFailed, intakeOnly: pick.intakeOnly })}</span>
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
  state.my = undefined;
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
    const radios = screen.getAllByRole("radio") as HTMLButtonElement[];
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

  it("khoá tự học chưa có lớp nào: không bắt chọn và ẨN hẳn mục (không còn ghi chú 'giáo viên sẽ xếp lớp')", () => {
    state.data = [];
    render(<Harness mode="self_paced" />);
    expect(pickState()).toMatchObject({ required: false, visible: false, intakeOnly: false });
    expect(screen.queryByRole("heading", { name: "Lớp học & lịch học" })).toBeNull();
    expect(screen.queryByText(/Giáo viên sẽ xếp lớp/)).toBeNull();
  });

  it("không truyền hình thức học (backend cũ) = tự học: ẩn mục, kể cả khi API trả lớp", () => {
    render(<Harness legacy />);
    expect(pickState()).toMatchObject({ visible: false, intakeOnly: false });
  });

  it("khoá tự học mà API vẫn trả lớp mở: không có lớp, ẩn mục, không bắt chọn, không chờ tải", () => {
    render(<Harness mode="self_paced" />);
    expect(pickState()).toMatchObject({ visible: false, required: false, pending: false, loadFailed: false, intakeOnly: false, classId: null });
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("khoá học theo lớp chưa có lớp nào: `intakeOnly`, mục lớp ghi 'Khoá học chưa mở lớp.'", () => {
    state.data = [];
    render(<Harness mode="cohort" />);
    expect(pickState()).toMatchObject({ required: false, visible: true, intakeOnly: true });
    expect(screen.getByText("Khoá học chưa mở lớp.")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("khoá học theo lớp mà mọi lớp đã đủ chỗ: `intakeOnly`, không hứa 'giáo viên sẽ xếp lớp'", () => {
    state.data = [makeOpenClass({ is_full: true, seats_left: 0 })];
    render(<Harness mode="cohort" />);
    expect(pickState()).toMatchObject({ required: false, intakeOnly: true });
    expect(screen.getByText("Tất cả lớp hiện đã đủ chỗ.")).toBeTruthy();
    expect(screen.queryByText(/Giáo viên sẽ xếp lớp/)).toBeNull();
  });

  it("khoá học theo lớp còn lớp có chỗ: bán bình thường (`intakeOnly` false), vẫn bắt chọn lớp", () => {
    render(<Harness mode="cohort" />);
    expect(pickState()).toMatchObject({ intakeOnly: false, required: true });
  });

  it("khoá học theo lớp nhưng chưa biết lớp (đang tải / lỗi / 404): KHÔNG chặn mua theo phỏng đoán", () => {
    state.data = undefined;
    state.isLoading = true;
    const { rerender } = render(<Harness mode="cohort" />);
    expect(pickState().intakeOnly).toBe(false);
    state.isLoading = false;
    state.isError = true;
    rerender(<Harness mode="cohort" />);
    expect(pickState().intakeOnly).toBe(false);
    state.isError = false;
    state.data = null;
    rerender(<Harness mode="cohort" />);
    expect(pickState().intakeOnly).toBe(false);
  });

  it("khoá học theo lớp: học viên đã ghi danh và phụ huynh không bao giờ `intakeOnly`", () => {
    state.data = [];
    const { unmount } = render(<Harness mode="cohort" isEnrolled />);
    expect(pickState().intakeOnly).toBe(false);
    unmount();
    state.role = "PARENT";
    render(<Harness mode="cohort" />);
    expect(pickState().intakeOnly).toBe(false);
  });

  it("backend chưa có endpoint (null): ẩn cả mục, không bắt chọn", () => {
    state.data = null;
    render(<Harness />);
    expect(pickState()).toMatchObject({ required: false, visible: false });
    expect(screen.queryByRole("heading", { name: "Lớp học & lịch học" })).toBeNull();
  });

  it("đang tải lần đầu: `pending` (nút mua phải khoá), chưa bắt chọn vì chưa biết có lớp không", () => {
    state.data = undefined;
    state.isLoading = true;
    render(<Harness />);
    expect(pickState()).toMatchObject({ pending: true, required: false, loadFailed: false });
  });

  it("đã ghi danh thì không `pending` dù danh sách lớp còn đang tải", () => {
    state.data = undefined;
    state.isLoading = true;
    render(<Harness isEnrolled />);
    expect(pickState().pending).toBe(false);
  });

  it("lỗi tải khi chưa có dữ liệu: CỐ Ý không chặn mua, báo rõ vẫn đăng ký được kèm 'Thử lại'", () => {
    state.data = undefined;
    state.isError = true;
    render(<Harness />);
    expect(pickState()).toMatchObject({ required: false, pending: false, loadFailed: true });
    expect(screen.getByText(/Bạn vẫn có thể đăng ký, giáo viên sẽ xếp lớp cho bạn/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("radio lấy TÊN từ tên lớp và MÔ TẢ từ số chỗ, không phải cả thẻ", () => {
    render(<Harness />);
    const radio = screen.getAllByRole("radio").find((r) => (r as HTMLButtonElement).value === "k1") as HTMLElement;
    expect(radio.getAttribute("aria-labelledby")).toBeTruthy();
    expect(document.getElementById(radio.getAttribute("aria-labelledby") as string)?.textContent).toBe("Lớp tối");
    expect(document.getElementById(radio.getAttribute("aria-describedby") as string)?.textContent).toBe("Còn 18 chỗ");
    expect(screen.getByRole("radiogroup").getAttribute("aria-required")).toBe("true");
  });
});

describe("CourseClassSection — đã ghi danh / phụ huynh", () => {
  it("đã ghi danh và là thành viên một lớp: hiện 'Lớp của bạn', không còn radio, không bắt chọn", () => {
    state.my = { supported: true, myClass: { class_id: "k1", class_name: "Lớp tối", status: "active", is_ended: false } };
    state.data = [makeOpenClass({ id: "k1", name: "Lớp tối", is_member: true }), makeOpenClass({ id: "k3", name: "Lớp khác" })];
    render(<Harness isEnrolled />);
    expect(screen.getByRole("status").textContent).toContain("Lớp của bạn: Lớp tối");
    // Tên lớp dẫn vào trang lớp của học viên.
    expect(screen.getByRole("link", { name: "Lớp tối" }).getAttribute("href")).toBe("/my-classes/k1");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(pickState().required).toBe(false);
  });

  it("đã ghi danh nhưng chưa vào lớp nào: 'Đang chờ giáo viên xếp lớp'", () => {
    state.my = { supported: true, myClass: null };
    render(<Harness isEnrolled />);
    expect(screen.getByRole("status").textContent).toBe("Đang chờ giáo viên xếp lớp");
  });

  it("đã ghi danh nhưng CHƯA BIẾT lớp của mình (đang tải / lỗi): không khẳng định 'Đang chờ xếp lớp'", () => {
    state.my = undefined;
    render(<Harness isEnrolled />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("lớp của học viên đã kết thúc (không còn trong danh sách lớp mở): vẫn hiện tên lớp, kèm '(đã kết thúc)'", () => {
    state.my = { supported: true, myClass: { class_id: "k9", class_name: "Lớp cũ", status: "active", is_ended: true } };
    state.data = [makeOpenClass({ id: "k3", name: "Lớp mới" })];
    render(<Harness isEnrolled />);
    expect(screen.getByRole("status").textContent).toContain("Lớp của bạn: Lớp cũ (đã kết thúc)");
    expect(screen.getByRole("status").textContent).not.toContain("Đang chờ");
  });

  it("lớp đã kết thúc và khoá không còn lớp mở nào: vẫn hiện mục để thấy lớp của mình", () => {
    state.my = { supported: true, myClass: { class_id: "k9", class_name: "Lớp cũ", status: "active", is_ended: true } };
    state.data = [];
    render(<Harness isEnrolled />);
    expect(pickState().visible).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("Lớp cũ");
  });

  it("backend cũ chưa có my-class (404): quay về `is_member` của lớp đang mở", () => {
    state.my = { supported: false };
    state.data = [makeOpenClass({ id: "k1", name: "Lớp tối", is_member: true })];
    render(<Harness isEnrolled />);
    expect(screen.getByRole("status").textContent).toContain("Lớp của bạn: Lớp tối");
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
