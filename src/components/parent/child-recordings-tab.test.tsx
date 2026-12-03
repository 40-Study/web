/**
 * Tab "Bản ghi buổi học" của phụ huynh: liệt kê buổi đã kết thúc của con (phân trang), mở một buổi thì tải và phát bản
 * ghi theo thứ tự phần; backend chưa cho phép thì báo một câu, không hiện như lỗi tải.
 */
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));

import { ChildRecordingsTab } from "./child-recordings-tab";
import { ApiError } from "@/lib/errors";
import { renderWithProviders } from "@/test/utils";

const session = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `Buổi ${id}`,
  class_id: "k1",
  class_name: "QA Ghi hình A",
  status: "ended",
  scheduled_at: "2026-10-09T01:55:00Z",
  started_at: "2026-10-09T01:55:00Z",
  ended_at: "2026-10-09T02:33:00Z",
  ...over,
});
const rec = (id: string, startedAt: string) => ({
  id, status: "completed", started_at: startedAt, ended_at: null, duration_seconds: 312, playback_url: `https://minio.local/${id}.mp4`,
});

beforeEach(() => {
  api.get.mockReset();
});

describe("ChildRecordingsTab", () => {
  it("gọi đúng endpoint của phụ huynh, mở buổi thì thấy các phần theo thứ tự thời gian", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url === "/parent/children/c1/live-sessions") {
        return { data: { data: [session("s1"), session("s2", { has_recording: false })], total: 2, page: 1, page_size: 20 } };
      }
      if (url === "/livestream/s1/recordings") {
        return { data: { message: "ok", data: [rec("r2", "2026-10-09T02:00:00Z"), rec("r1", "2026-10-09T01:55:00Z")] } };
      }
      throw new Error(`unexpected ${url}`);
    });
    renderWithProviders(<ChildRecordingsTab childId="c1" />);

    expect(await screen.findByText("Buổi s1")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/parent/children/c1/live-sessions", { params: { status: "ended", page: 1, page_size: 20 } });
    expect(screen.getByText("Không có bản ghi")).toBeTruthy();
    // Chưa mở buổi nào thì không gọi danh sách bản ghi.
    expect(api.get).toHaveBeenCalledTimes(1);

    const toggle = screen.getByRole("button", { name: "Xem bản ghi: Buổi s1" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(document.getElementById(toggle.getAttribute("aria-controls") as string)).not.toBeNull();
    const parts = await screen.findAllByTestId("recording-part");
    expect(parts.map((p) => p.textContent)).toEqual(["Phần 1/2 · ", "Phần 2/2 · "]);
    // Vừa một trang: không cần dòng đếm, không có "Tải thêm".
    expect(screen.queryByTestId("child-recordings-loaded-count")).toBeNull();
    expect(screen.queryByRole("button", { name: "Tải thêm buổi" })).toBeNull();
  });

  it("backend từ chối (chưa có quyền/endpoint): một câu trung tính, không có nút Thử lại", async () => {
    api.get.mockRejectedValue(new ApiError(403, "ERR_CHILD_NOT_LINKED", "forbidden"));
    renderWithProviders(<ChildRecordingsTab childId="c1" />);
    expect(await screen.findByText("Bạn chưa xem được bản ghi buổi học của con.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
  });

  it("chưa có buổi nào đã kết thúc: trạng thái trống", async () => {
    api.get.mockResolvedValue({ data: { data: [], total: 0, page: 1, page_size: 20 } });
    renderWithProviders(<ChildRecordingsTab childId="c1" />);
    await waitFor(() => expect(screen.getByText("Chưa có buổi học trực tuyến nào đã kết thúc.")).toBeTruthy());
  });
  it("mở một buổi mà backend từ chối (rời lớp / bị mời khỏi buổi / hết liên kết): câu trung tính, không có Thử lại", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url === "/parent/children/c1/live-sessions") return { data: { data: [session("s1")], total: 1, page: 1, page_size: 20 } };
      throw new ApiError(403, "FORBIDDEN", "forbidden");
    });
    renderWithProviders(<ChildRecordingsTab childId="c1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Xem bản ghi: Buổi s1" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Bạn không còn xem được bản ghi buổi này của con (con đã rời lớp, bị mời khỏi buổi, hoặc liên kết phụ huynh hết hiệu lực)."
    );
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
  });
  it("mở 'Báo cáo tập trung' của một buổi thì mới tải analytics của đúng con và đúng buổi", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url === "/parent/children/c1/live-sessions") return { data: { data: [session("s1")], total: 1, page: 1, page_size: 20 } };
      if (url === "/study-assist/session-analytics") {
        return {
          data: {
            data: {
              kpis: { focus_score: 77, on_tab_pct: 90, gaze_aligned_pct: null, quiz_correct: 0, quiz_total: 0, recovery_rate: null },
              attention_bins: [{
                bin_start_sec: 0, on_tab_seconds: 30, gaze_aligned_seconds: null, taking_notes_seconds: 0, look_away_seconds: 0,
                face_absent_seconds: 0, drowsy_seconds: 0, interaction_count: 2, focus_score: 77, state: "focused", camera_mode: "off", calibration_quality: "none",
              }],
              quiz_interventions: [],
              chapters: [],
            },
          },
        };
      }
      throw new Error(`unexpected ${url}`);
    });
    renderWithProviders(<ChildRecordingsTab childId="c1" />);
    const toggle = await screen.findByRole("button", { name: "Xem báo cáo tập trung: Buổi s1" });
    expect(api.get).toHaveBeenCalledTimes(1);
    fireEvent.click(toggle);
    expect(await screen.findByTestId("session-analytics")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/study-assist/session-analytics", expect.objectContaining({ params: { session_id: "s1", user_id: "c1" } }));
    expect(screen.getAllByText("Không bật camera").length).toBeGreaterThan(0);
  });
});
