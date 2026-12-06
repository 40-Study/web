import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { CourseReviewDetailDialog } from "./course-review-detail-dialog";

const state = vi.hoisted(() => ({ mode: "self_paced" as string | undefined }));

vi.mock("@/hooks/queries/use-courses", () => ({
  useCourse: () => ({
    data: { id: "c1", title: "Toán 9", price: 100000, level: "beginner", description: "Mô tả", delivery_mode: state.mode },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/queries/use-sections", () => ({
  useSections: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("@/hooks/queries/use-lessons", () => ({ useLessons: () => ({ data: [], isLoading: false, isError: false }) }));

import { classService } from "@/services/class.service";
import { sessionService } from "@/services/session.service";

const renderDialog = () => renderWithQuery(<CourseReviewDetailDialog courseId="c1" onClose={vi.fn()} />);

describe("CourseReviewDetailDialog: hình thức học", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("khoá tự học: chỉ hiện hình thức, không hỏi danh sách lớp", () => {
    state.mode = "self_paced";
    const list = vi.spyOn(classService, "list");
    renderDialog();
    expect(screen.getByTestId("course-delivery-mode").textContent).toContain("Tự học");
    expect(screen.queryByTestId("course-class-summary")).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  it("khoá thiếu delivery_mode (backend cũ): coi là tự học", () => {
    state.mode = undefined;
    renderDialog();
    expect(screen.getByTestId("course-delivery-mode").textContent).toContain("Tự học");
  });

  it("khoá học theo lớp: hiện số lớp và số lớp đã có lịch", async () => {
    state.mode = "cohort";
    vi.spyOn(classService, "list").mockResolvedValue([{ id: "k1" }, { id: "k2" }, { id: "k3" }] as never);
    vi.spyOn(sessionService, "getSchedules").mockImplementation((id: string) =>
      Promise.resolve(id === "k1" ? [{ id: "s1" }] : []) as never
    );
    renderDialog();
    expect(screen.getByTestId("course-delivery-mode").textContent).toContain("Học theo lớp");
    expect(await screen.findByText("3 lớp, 1 lớp đã có lịch học")).toBeTruthy();
  });

  it("khoá học theo lớp chưa có lớp nào: nói rõ", async () => {
    state.mode = "cohort";
    vi.spyOn(classService, "list").mockResolvedValue([] as never);
    renderDialog();
    expect(await screen.findByText("Chưa có lớp nào")).toBeTruthy();
  });
});
