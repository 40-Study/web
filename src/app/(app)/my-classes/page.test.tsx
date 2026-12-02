/**
 * "Lớp của tôi": mỗi lớp một thẻ (khoá, giảng viên, buổi tới, số bài cần làm), lớp đã kết thúc tách riêng, khoá tự học
 * không hỏi lớp, lỗi tải lần đầu không kết luận "chưa có lớp". Đồng hồ ghim.
 */
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/utils";

const getMyClass = vi.fn();
let enrolled: { data: unknown; isLoading: boolean; isError: boolean; refetch: () => unknown };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/my-classes",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));
vi.mock("@/hooks/use-courses", () => ({ useEnrolledCourses: () => enrolled }));
vi.mock("@/services/my-class.service", () => ({ myClassService: { get: (id: string) => getMyClass(id) } }));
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
  getMyClass.mockReset();
  getMyClass.mockImplementation(async (id: string) =>
    id === "c1"
      ? { supported: true, myClass: { class_id: "K2", class_name: "Lớp ReactJS K12", status: "active", is_ended: false } }
      : id === "c3"
        ? { supported: true, myClass: { class_id: "K0", class_name: "Lớp AAA chưa có lịch", status: "active", is_ended: false } }
      : id === "c2"
        ? { supported: true, myClass: { class_id: "K1", class_name: "Lớp Python K3", status: "completed", is_ended: true } }
        : { supported: true, myClass: null },
  );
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
    // Khoá tự học không có lớp: không hỏi `/my-class`.
    expect(getMyClass).not.toHaveBeenCalledWith("self");
  });

  it("chưa ở lớp nào: trạng thái trống dẫn sang Khoá học của tôi", async () => {
    enrolled = { ...enrolled, data: [course("self", "self_paced")] };
    renderWithProviders(<MyClassesPage />);
    expect(await screen.findByText("Bạn chưa ở lớp nào.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Khoá học của tôi" }).getAttribute("href")).toBe("/my-courses");
  });

  it("lớp của một khoá lỗi lần đầu: báo lỗi + Thử lại, không kết luận 'chưa ở lớp nào'", async () => {
    getMyClass.mockRejectedValue(new Error("500"));
    renderWithProviders(<MyClassesPage />);
    expect(await screen.findByRole("button", { name: "Thử lại" }, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText("Bạn chưa ở lớp nào.")).toBeNull();
  });
});
