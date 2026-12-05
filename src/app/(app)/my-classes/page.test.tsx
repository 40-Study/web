/**
 * "Lớp của tôi": mỗi lớp một thẻ (khoá, giảng viên, buổi tới, số bài cần làm), lớp đã kết thúc tách riêng, hiện cả lớp không
 * gắn khoá và nhiều lớp cùng khoá, lỗi tải lần đầu không kết luận "chưa có lớp". Đồng hồ ghim.
 */
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";

const listMyClasses = vi.fn();
let enrolled: { data: unknown; isLoading: boolean; isError: boolean; refetch: () => unknown };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/my-classes",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));
vi.mock("@/hooks/use-courses", () => ({ useEnrolledCourses: () => enrolled }));
vi.mock("@/services/my-class.service", () => ({ myClassService: { list: () => listMyClasses() } }));
vi.mock("@/hooks/queries/use-class-schedule", () => ({
  useMyTimetableEntries: () => ({
    data: {
      entries: [{ class_id: "K2", class_name: "Lớp ReactJS K12", session_id: "s1", date: "2026-12-03", day_of_week: 4, start_time: "19:00", end_time: "21:00", status: "scheduled" }],
      cancelled: [],
    },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/queries/use-my-assignment-list", () => ({
  useMyAssignmentList: () => ({
    data: [
      { id: "a1", title: "Bài 1", class_id: "K2", is_published: true, start_time: "2026-11-25T00:00:00Z", end_time: "2026-12-05T10:00:00Z", my_submission: null },
      { id: "a2", title: "Bài 2", class_id: "K2", is_published: true, start_time: "2026-11-25T00:00:00Z", end_time: "2026-12-06T10:00:00Z", my_submission: null },
    ],
    isLoading: false,
    isError: false,
  }),
}));

import MyClassesPage from "./page";

const course = (id: string, deliveryMode = "cohort") => ({ id, title: `Khoá ${id}`, slug: id, deliveryMode, instructor: { id: "t", name: "Cô Lan" } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T08:00:00Z")); // 15:00 VN
  listMyClasses.mockReset();
  listMyClasses.mockResolvedValue([
    { class_id: "K2", class_name: "Lớp ReactJS K12", status: "active", is_ended: false, course_id: "c1", course_title: "Khoá c1" },
    { class_id: "K0", class_name: "Lớp AAA chưa có lịch", status: "active", is_ended: false, course_id: "c3", course_title: "Khoá c3" },
    { class_id: "K1", class_name: "Lớp Python K3", status: "completed", is_ended: true, course_id: "c2", course_title: "Khoá c2" },
  ]);
  enrolled = { data: [course("c3"), course("c1"), course("c2"), course("self", "self_paced")], isLoading: false, isError: false, refetch: vi.fn() };
});
afterEach(() => vi.useRealTimers());

describe("/my-classes", () => {
  it("thẻ lớp: khoá, giảng viên, buổi tới, số bài cần làm, link vào lớp; lớp đã kết thúc tách riêng", async () => {
    renderWithProviders(<MyClassesPage />);
    const link = await screen.findByRole("link", { name: /Lớp ReactJS K12/ });
    expect(link.getAttribute("href")).toBe("/my-classes/K2");
    expect(link.textContent).toContain("Khoá c1");
    expect(link.textContent).toContain("Cô Lan");
    expect(link.textContent).toContain("Ngày mai, 19:00–21:00");
    expect(link.textContent).toContain("2 bài cần làm");
    // Lớp có buổi sớm nhất đứng đầu, dù tên xếp sau; lớp chưa có buổi trong 7 ngày ghi rõ.
    const active = screen.getByRole("list", { name: "Lớp đang học" });
    expect([...active.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Lớp ReactJS K12", "Lớp AAA chưa có lịch"]);
    expect(screen.getByRole("link", { name: /Lớp AAA/ }).textContent).toContain("Chưa có buổi trong 7 ngày tới");
    expect(screen.getByRole("heading", { name: "Lớp đã kết thúc (1)" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Lớp Python K3/ }).textContent).toContain("Đã kết thúc");
  });

  it("hiện cả lớp không gắn khoá và hai lớp cùng một khoá (không che nhau)", async () => {
    listMyClasses.mockResolvedValue([
      { class_id: "F1", class_name: "Lớp danh bạ - Trung tâm ABC", status: "active", is_ended: false, course_id: null, course_title: null },
      { class_id: "R1", class_name: "Lớp ReactJS K12", status: "active", is_ended: false, course_id: "c1", course_title: "Khoá c1" },
      { class_id: "R2", class_name: "Lớp ReactJS K13", status: "active", is_ended: false, course_id: "c1", course_title: "Khoá c1" },
    ]);
    renderWithProviders(<MyClassesPage />);
    const free = await screen.findByRole("link", { name: /Lớp danh bạ - Trung tâm ABC/ });
    expect(free.getAttribute("href")).toBe("/my-classes/F1");
    // Lớp không gắn khoá: không có dòng khoá/giảng viên.
    expect(free.textContent).not.toContain("Khoá");
    expect(free.textContent).not.toContain("Cô Lan");
    expect(screen.getByRole("link", { name: /Lớp ReactJS K12/ }).getAttribute("href")).toBe("/my-classes/R1");
    expect(screen.getByRole("link", { name: /Lớp ReactJS K13/ }).getAttribute("href")).toBe("/my-classes/R2");
  });

  it("chưa ở lớp nào: trạng thái trống dẫn sang Khoá học của tôi", async () => {
    listMyClasses.mockResolvedValue([]);
    enrolled = { ...enrolled, data: [course("self", "self_paced")] };
    renderWithProviders(<MyClassesPage />);
    expect(await screen.findByText("Bạn chưa ở lớp nào.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Khoá học của tôi" }).getAttribute("href")).toBe("/my-courses");
  });

  it("lớp của một khoá lỗi lần đầu: báo lỗi + Thử lại, không kết luận 'chưa ở lớp nào'", async () => {
    listMyClasses.mockRejectedValue(new Error("500"));
    renderWithProviders(<MyClassesPage />);
    expect(await screen.findByRole("button", { name: "Thử lại" }, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText("Bạn chưa ở lớp nào.")).toBeNull();
  });
});
