/**
 * "Khoá học của tôi" + lớp (contract class-selection, Web mục 4): mỗi thẻ hiện tên lớp của học viên, hoặc "Chờ xếp lớp"
 * khi khoá có lớp mà học viên chưa được xếp. Nguồn là GET /courses/:id/my-class (thấy cả lớp đã kết thúc); backend cũ
 * chưa có endpoint thì quay về `is_member` của lớp đang mở. GET /classes/me chỉ trả lớp của giảng viên nên không dùng.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeOpenClass } from "@/test/open-class-fixture";
import type { OpenClassesEntry } from "@/hooks/queries/use-class-selection";

const entry = (classes: OpenClassesEntry["classes"]): OpenClassesEntry => ({ classes, isError: false, isLoading: false, refetch: vi.fn() });
const asked = vi.hoisted(() => ({ ids: [] as string[][] }));
const byCourse = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const myClasses = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const modes = vi.hoisted(() => ({ value: {} as Record<string, string> }));
const extra = vi.hoisted(() => ({ count: 0 }));

const course = (id: string, title: string) => ({
  id,
  slug: id,
  title,
  thumbnail: "",
  progress: 0,
  completedLessons: 0,
  totalLessons: 5,
  enrolledAt: "2026-11-01T00:00:00Z",
  watchedSeconds: 0,
  deliveryMode: modes.value[id],
});

vi.mock("@/stores/auth.store", () => ({ useAuthStore: () => ({ user: { name: "An Nguyễn" } }) }));
vi.mock("@/hooks/use-courses", () => ({
  useEnrolledCourses: () => ({
    data: [
      course("c1", "Toán 9"),
      course("c2", "Lý 9"),
      course("c3", "Hoá 9"),
      course("c4", "Văn 9"),
      ...Array.from({ length: extra.count }, (_, i) => course(`x${i}`, `Khoá thêm ${i}`)),
    ],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/queries/use-certificates", () => ({ useMyCertificates: () => ({ data: undefined }) }));
vi.mock("@/hooks/queries/use-class-selection", () => ({
  useOpenClassesByCourse: (ids: string[]) => {
    asked.ids.push(ids);
    return { byCourse: byCourse.value, isLoading: false };
  },
  useMyClassByCourse: () => myClasses.value,
}));
vi.mock("@/components/student/stats-widgets", () => ({ StatsWidgets: () => null }));
vi.mock("@/components/student/current-course-hero", () => ({ CurrentCourseHero: () => null }));
vi.mock("@/components/student/other-courses-sidebar", () => ({ OtherCoursesSidebar: () => null }));
vi.mock("@/components/student/achievement-sidebar", () => ({ AchievementSidebar: () => null }));
vi.mock("@/components/student/support-card", () => ({ SupportCard: () => null }));

import MyCoursesPage from "./page";

describe("MyCoursesPage — lớp của học viên", () => {
  it("vào lớp -> tên lớp; có lớp mà chưa được xếp -> 'Chờ xếp lớp'; khoá không có lớp / không có endpoint -> không hiện gì", () => {
    byCourse.value = {
      c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối" }), makeOpenClass({ id: "k2", name: "Lớp khác" })]),
      c2: entry([makeOpenClass({ id: "k3", name: "Lớp sáng" })]),
      c3: entry([]),
      c4: entry(null),
    };
    myClasses.value = {
      c1: { supported: true, myClass: { class_id: "k1", class_name: "Lớp tối", status: "active", is_ended: false } },
      c2: { supported: true, myClass: null },
      c3: { supported: true, myClass: null },
      c4: { supported: true, myClass: null },
    };
    render(<MyCoursesPage />);
    const card = (title: string) => screen.getByText(title).closest('[data-testid="enrolled-course-card"]') as HTMLElement;

    expect(within(card("Toán 9")).getByText("Vào lớp: Lớp tối")).toBeTruthy();
    expect(within(card("Lý 9")).getByText("Chờ xếp lớp")).toBeTruthy();
    expect(within(card("Hoá 9")).queryByText("Chờ xếp lớp")).toBeNull();
    expect(within(card("Văn 9")).queryByText("Chờ xếp lớp")).toBeNull();
  });

  it("lớp đã kết thúc: vẫn hiện tên lớp (không bị 'Chờ xếp lớp' sai) dù khoá có lớp mới đang mở", () => {
    byCourse.value = { c1: entry([makeOpenClass({ id: "k9", name: "Lớp mới" })]) };
    myClasses.value = {
      c1: { supported: true, myClass: { class_id: "k1", class_name: "Lớp cũ", status: "active", is_ended: true } },
    };
    render(<MyCoursesPage />);
    const card = screen.getByText("Toán 9").closest('[data-testid="enrolled-course-card"]') as HTMLElement;
    expect(within(card).getByText(/Vào lớp: Lớp cũ/).textContent).toContain("(đã kết thúc)");
    expect(within(card).queryByText("Chờ xếp lớp")).toBeNull();
  });

  it("chưa biết lớp của mình (my-class đang tải / lỗi): không hiện 'Chờ xếp lớp'", () => {
    byCourse.value = { c1: entry([makeOpenClass({ id: "k3" })]) };
    myClasses.value = { c1: undefined };
    render(<MyCoursesPage />);
    expect(within(screen.getByText("Toán 9").closest('[data-testid="enrolled-course-card"]') as HTMLElement).queryByText("Chờ xếp lớp")).toBeNull();
  });

  it("backend cũ chưa có my-class (404): quay về is_member của lớp đang mở", () => {
    byCourse.value = { c1: entry([makeOpenClass({ id: "k1", name: "Lớp tối", is_member: true })]) };
    myClasses.value = { c1: { supported: false } };
    render(<MyCoursesPage />);
    expect(within(screen.getByText("Toán 9").closest('[data-testid="enrolled-course-card"]') as HTMLElement).getByText("Vào lớp: Lớp tối")).toBeTruthy();
  });

  it("chỉ hỏi lớp của các khoá đang hiện trong lưới", () => {
    expect(asked.ids.at(-1)).toEqual(["c1", "c2", "c3", "c4"]);
  });

  it("khoá tự học không có lớp: không 'Chờ xếp lớp' dù API còn trả lớp mở", () => {
    modes.value = { c2: "self_paced" };
    byCourse.value = { c2: entry([makeOpenClass({ id: "k3", name: "Lớp sáng" })]) };
    myClasses.value = { c2: { supported: true, myClass: null } };
    render(<MyCoursesPage />);
    const card = screen.getByText("Lý 9").closest('[data-testid="enrolled-course-card"]') as HTMLElement;
    expect(within(card).queryByText("Chờ xếp lớp")).toBeNull();
    expect(within(card).getByTestId("course-delivery-mode-badge").textContent).toBe("Tự học");
    modes.value = {};
  });

  it("'Xem tất cả' mở rộng danh sách khoá đã ghi danh ngay trong trang (không sang /courses), 'Thu gọn' đóng lại", () => {
    extra.count = 5; // 9 khoá > 6
    byCourse.value = {};
    myClasses.value = {};
    render(<MyCoursesPage />);
    expect(screen.getAllByTestId("enrolled-course-card")).toHaveLength(6);
    expect(screen.queryByRole("link", { name: /Xem tất cả/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xem tất cả (9)" }));
    expect(screen.getAllByTestId("enrolled-course-card")).toHaveLength(9);
    expect(asked.ids.at(-1)).toHaveLength(9);
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }));
    expect(screen.getAllByTestId("enrolled-course-card")).toHaveLength(6);
    extra.count = 0;
  });
});
