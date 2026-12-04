/**
 * Con tắt một quyền xem thì backend trả 403 ERR_CHILD_PERMISSION_DENIED cho tab tương ứng. Đây không phải sự cố
 * tải: tab phải nói "Con chưa cấp quyền xem ..." (không có "Thử lại", không phải role=alert), kể cả khi còn dữ liệu
 * cache từ trước lúc con tắt quyền. Lỗi 403 khác vẫn là lỗi tải thường.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { clickTab } from "@/test/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "child-1" }),
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: { src: string; alt: string }) => <img src={props.src} alt={props.alt} />,
}));
vi.mock("@/components/parent/child-overview-tab", () => ({ ChildOverviewTab: () => null }));
vi.mock("@/hooks/queries/use-conversations", () => ({ useCreateDirectConversation: () => ({ mutate: vi.fn(), isPending: false }) }));

const state = vi.hoisted(() => ({ code: "ERR_CHILD_PERMISSION_DENIED", gradesData: undefined as unknown }));
const failed = (data?: unknown) => ({
  data,
  isLoading: false,
  isError: true,
  error: new ApiError(403, state.code, "Không có quyền xem."),
  refetch: vi.fn(),
});

vi.mock("@/hooks/queries/use-parent-dashboard", () => ({
  useChildOverview: () => ({
    isLoading: false,
    data: {
      id: "child-1", username: "be_an", full_name: "Bé An", relationship: "parent", total_xp: 120, current_streak: 3,
      enrolled_courses: 2, completed_courses: 1, total_study_minutes: 180,
      can_view_progress: true, can_view_grades: true, can_view_attendance: true,
    },
  }),
  useChildCourses: () => failed(),
  useChildGrades: () => failed(state.gradesData),
  useChildTimetable: () => failed(),
  useChildAttendance: () => ({ data: undefined, isLoading: false }),
  useChildAttendancePages: () => ({
    stats: undefined, total: 0, records: [], retry: vi.fn(), isLoading: false, isFetchingMore: false,
    isError: true, error: new ApiError(403, state.code, "Không có quyền xem điểm danh."),
  }),
  useChildAssignments: () => failed(),
}));

import ChildDetailPage from "./page";

beforeEach(() => {
  state.code = "ERR_CHILD_PERMISSION_DENIED";
  state.gradesData = undefined;
});

const cases: Array<[string, string]> = [
  ["Khoá học", "Con chưa cấp quyền xem tiến độ học tập"],
  ["Điểm số", "Con chưa cấp quyền xem điểm số"],
  ["Lịch học", "Con chưa cấp quyền xem điểm danh và chuyên cần nên thời khoá biểu chưa hiện"],
  ["Điểm danh", "Con chưa cấp quyền xem điểm danh và chuyên cần"],
  ["Bài tập", "Con chưa cấp quyền xem tiến độ học tập"],
];

describe("ChildDetailPage — con tắt quyền xem (403 ERR_CHILD_PERMISSION_DENIED)", () => {
  it.each(cases)("tab %s: nói rõ con chưa cấp quyền, không có lỗi tải hay Thử lại", (tab, text) => {
    render(<ChildDetailPage />);
    clickTab(screen.getByRole("tab", { name: new RegExp(`^${tab}`) }));

    expect(screen.getByRole("status").textContent).toContain(text);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/Không tải được/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it("điểm còn trong cache từ trước lúc con tắt quyền không được tiếp tục hiện", () => {
    state.gradesData = {
      grades: [{ id: "g-1", class_name: "Lớp Toán 9A", title: "Kiểm tra 15 phút", type: "quiz", score: 9, max_score: 10, percentage: 90, graded_at: "2026-11-20T09:00:00+07:00" }],
      average_score: 9,
    };
    render(<ChildDetailPage />);
    clickTab(screen.getByRole("tab", { name: /^Điểm số/ }));

    expect(screen.getByRole("status").textContent).toContain("Con chưa cấp quyền xem điểm số");
    expect(screen.queryByText("Kiểm tra 15 phút")).toBeNull();
  });

  it("403 khác (vd. chưa liên kết) vẫn là lỗi tải có Thử lại", () => {
    state.code = "ERR_CHILD_NOT_LINKED";
    render(<ChildDetailPage />);
    clickTab(screen.getByRole("tab", { name: /^Điểm số/ }));

    expect(screen.getByRole("alert").textContent).toMatch(/Không tải được điểm số/);
    expect(screen.queryByText(/Con chưa cấp quyền/)).toBeNull();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
  });
});
