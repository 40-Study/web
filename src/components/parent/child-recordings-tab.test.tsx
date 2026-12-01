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

    fireEvent.click(screen.getByRole("button", { name: "Xem bản ghi" }));
    const parts = await screen.findAllByTestId("recording-part");
    expect(parts.map((p) => p.textContent)).toEqual(["Phần 1/2 · ", "Phần 2/2 · "]);
    expect(screen.getByTestId("child-recordings-loaded-count").textContent).toBe("Đang hiện 2/2 buổi");
    expect(screen.queryByRole("button", { name: "Tải thêm buổi cũ hơn" })).toBeNull();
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
});
