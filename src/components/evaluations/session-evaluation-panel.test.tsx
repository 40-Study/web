/**
 * Nhận xét sau buổi học: danh sách + chi tiết cho học viên và phụ huynh (đúng endpoint theo vai), `?evaluation=` mở sẵn
 * chi tiết (đích của thông báo), điểm hiểu bài bị ẩn khi phụ huynh không có quyền xem điểm.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));

import { SessionEvaluationPanel } from "./session-evaluation-panel";
import { renderWithProviders } from "@/test/utils";

const item = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  student_id: "c1",
  source_type: "live",
  session_title: `Buổi ${id}`,
  context_title: "Toán 9A",
  session_started_at: "2026-12-05T01:00:00Z",
  session_ended_at: "2026-12-05T02:30:00Z",
  overall_score: 82,
  focus_score: 90,
  engagement_score: 75,
  comprehension_score: null,
  discipline_score: null,
  performance_band: "good",
  headline: `Tóm tắt ${id}`,
  summary: "",
  created_at: "2026-12-05T02:31:00Z",
  grades_hidden: false,
  ...over,
});
const detail = (id: string, over: Record<string, unknown> = {}) => ({
  ...item(id),
  ai_analysis: {
    headline: `Tóm tắt ${id}`,
    summary: "Em tập trung tốt.",
    strengths: ["Hay phát biểu"],
    areas_to_improve: ["Ghi chép chưa đủ"],
    parent_action_items: ["Nhắc con ôn lại bài"],
    student_next_steps: ["Làm lại bài 3"],
    topic_mastery: "",
    key_moments: [],
  },
  ...over,
});

const mockApi = (listItems: unknown[], details: Record<string, unknown>) =>
  api.get.mockImplementation(async (url: string) => {
    if (/session-evaluations$/.test(url)) return { data: { data: { items: listItems, total: listItems.length, page: 1, page_size: 10 } } };
    const id = url.split("/").pop() as string;
    return { data: { data: details[id] } };
  });

beforeEach(() => {
  api.get.mockReset();
  window.history.replaceState(null, "", "/");
});

describe("SessionEvaluationPanel", () => {
  it("học viên: gọi /me/session-evaluations, bấm một nhận xét thì mở chi tiết với bước tiếp theo của học viên", async () => {
    mockApi([item("e1")], { e1: detail("e1") });
    renderWithProviders(<SessionEvaluationPanel scope={{ kind: "student" }} emptyText="trống" />);

    fireEvent.click(await screen.findByRole("button", { name: /Xem nhận xét: Buổi e1/ }));
    expect(await screen.findByText("Em tập trung tốt.")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/me/session-evaluations", { params: { page: 1, page_size: 10 } });
    expect(api.get).toHaveBeenCalledWith("/me/session-evaluations/e1");
    expect(screen.getByText("Làm lại bài 3")).toBeTruthy();
    expect(screen.queryByText("Nhắc con ôn lại bài")).toBeNull();
    expect(window.location.search).toBe("?evaluation=e1");
  });

  it("phụ huynh: gọi endpoint của con, ?evaluation= mở sẵn chi tiết, thấy gợi ý cho phụ huynh và ghi chú ẩn điểm", async () => {
    window.history.replaceState(null, "", "/parent/children/c1?tab=evaluations&evaluation=e2");
    mockApi([item("e2", { grades_hidden: true })], { e2: detail("e2", { grades_hidden: true }) });
    renderWithProviders(<SessionEvaluationPanel scope={{ kind: "parent", childId: "c1" }} emptyText="trống" />);

    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/parent/children/c1/session-evaluations/e2"));
    expect(await screen.findByText("Nhắc con ôn lại bài")).toBeTruthy();
    expect(screen.queryByText("Làm lại bài 3")).toBeNull();
    expect(screen.getByText(/Con chưa cấp quyền xem điểm số/)).toBeTruthy();
  });

  it("chưa có nhận xét thì hiện câu trống; lỗi tải thì báo lỗi chứ không hiện như trống", async () => {
    mockApi([], {});
    const { unmount } = renderWithProviders(<SessionEvaluationPanel scope={{ kind: "student" }} emptyText="Bạn chưa có nhận xét nào." />);
    expect(await screen.findByText("Bạn chưa có nhận xét nào.")).toBeTruthy();
    unmount();

    api.get.mockRejectedValue(new Error("boom"));
    renderWithProviders(<SessionEvaluationPanel scope={{ kind: "student" }} emptyText="Bạn chưa có nhận xét nào." />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("Bạn chưa có nhận xét nào.")).toBeNull();
  });
});
