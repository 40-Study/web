/**
 * A-08: trang danh sách buổi livestream của học viên. Giờ hiển thị theo giờ Việt Nam (không lệch 7 giờ),
 * chỉ buổi đang live mới có nút "Vào lớp", trạng thái bằng tiếng Việt.
 */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import StudentLivestreamPage from "./page";
import { mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const base = {
  description: "",
  host_id: "h",
  class_id: "c",
  room_name: "r",
  max_viewers: 100,
  is_recorded: false,
  settings: "{}",
  created_at: "2026-10-01T00:00:00+07:00",
};

function mockSessions(data: unknown[]) {
  mockApi.get.mockResolvedValue({ data: { data, total: data.length, page: 1, page_size: 50 } });
}

beforeEach(() => resetMockApi());
afterEach(() => vi.restoreAllMocks());

describe("StudentLivestreamPage", () => {
  it("chia nhóm, giờ VN đúng, chỉ buổi đang live có nút Vào lớp", async () => {
    mockSessions([
      { ...base, id: "soon", title: "Live hỏi đáp Next.js", status: "scheduled", scheduled_at: "2026-10-05T20:30:00+07:00", scheduled_end_at: "2026-10-05T22:00:00+07:00", location: "Phòng A101" },
      { ...base, id: "now", title: "Buổi đang diễn ra", status: "live", scheduled_at: "2026-10-03T19:00:00+07:00" },
      { ...base, id: "old", title: "Buổi đã xong", status: "ended", scheduled_at: "2026-09-20T19:00:00+07:00" },
    ]);
    renderWithProviders(<StudentLivestreamPage />);

    expect(await screen.findByText("Live hỏi đáp Next.js")).toBeTruthy();
    expect(screen.getByText(/20:30 – 22:00/)).toBeTruthy();
    expect(screen.getByText("Phòng A101")).toBeTruthy();
    expect(screen.getByText("Đang trực tiếp")).toBeTruthy();
    expect(screen.getByText("Sắp diễn ra")).toBeTruthy();
    expect(screen.getByText("Đã kết thúc")).toBeTruthy();

    // C3: buổi đã kết thúc thêm nút Xem bản ghi; chỉ buổi đang live có nút Vào lớp.
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(screen.getByRole("link", { name: /Vào lớp/ }).getAttribute("href")).toBe("/rooms/now");
    expect(screen.getByRole("link", { name: "Xem bản ghi" }).getAttribute("href")).toBe("/rooms/old/recordings");
    expect(screen.getByText("Chưa bắt đầu")).toBeTruthy();
  });

  it("chưa có buổi nào: hiện trạng thái trống", async () => {
    mockSessions([]);
    renderWithProviders(<StudentLivestreamPage />);
    expect(await screen.findByText(/Chưa có buổi học trực tiếp nào/)).toBeTruthy();
  });

  it("API lỗi: báo lỗi thay vì trang trống", async () => {
    mockApi.get.mockRejectedValue(new Error("boom"));
    renderWithProviders(<StudentLivestreamPage />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
  it("nhiều hơn một trang: nói rõ đã tải bao nhiêu trên tổng, 'Tải thêm' lấy trang sau tới khi đủ", async () => {
    const ended = (i: number) => ({
      ...base,
      id: `e${i}`,
      title: `Buổi cũ ${i}`,
      status: "ended",
      scheduled_at: new Date(Date.UTC(2026, 8, 1, 12) + i * 3_600_000).toISOString(),
    });
    const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, k) => ended(from - k));
    // 110 buổi: trang 1 = 110..61, trang 2 = 61..12 (61 lặp lại vì danh sách bị đẩy lùi), trang 3 = 11..1.
    mockApi.get
      .mockResolvedValueOnce({ data: { data: range(110, 61), total: 110, page: 1, page_size: 50 } })
      .mockResolvedValueOnce({ data: { data: range(61, 12), total: 110, page: 2, page_size: 50 } })
      .mockResolvedValueOnce({ data: { data: range(11, 1), total: 110, page: 3, page_size: 50 } });
    renderWithProviders(<StudentLivestreamPage />);

    expect(await screen.findByText("Buổi cũ 110")).toBeTruthy();
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 50/110 buổi");
    expect(mockApi.get.mock.calls[0][1]).toEqual({ params: { page: 1, page_size: 50 } });

    fireEvent.click(screen.getByRole("button", { name: "Tải thêm buổi cũ hơn" }));
    expect(await screen.findByText("Buổi cũ 12")).toBeTruthy();
    expect(screen.getAllByText("Buổi cũ 61")).toHaveLength(1);
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 99/110 buổi");
    expect(mockApi.get.mock.calls[1][1]).toEqual({ params: { page: 2, page_size: 50 } });

    fireEvent.click(screen.getByRole("button", { name: "Tải thêm buổi cũ hơn" }));
    expect(await screen.findByText("Buổi cũ 1")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Tải thêm buổi cũ hơn" })).toBeNull());
    expect(mockApi.get).toHaveBeenCalledTimes(3);
  });
});
