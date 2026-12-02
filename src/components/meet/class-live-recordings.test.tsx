import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import { ClassLiveRecordings, sessionTimeLabel } from "./class-live-recordings";
import { mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const s = (id: string, classId: string, endedAt: string, over: Record<string, unknown> = {}) => ({
  id,
  class_id: classId,
  title: `Buổi ${id}`,
  status: "ended",
  ended_at: endedAt,
  ...over,
});
const page = (data: unknown[], total = data.length) => ({ data: { data, total, page: 1, page_size: 20 } });

beforeEach(() => resetMockApi());

describe("ClassLiveRecordings", () => {
  it("lọc lớp ở backend (class_id + status=ended), mới nhất trước, mỗi buổi link tới trang bản ghi", async () => {
    // b thuộc lớp khác (backend cũ bỏ qua class_id): vẫn bị lọc ở client.
    mockApi.get.mockResolvedValue(
      page([s("a", "c1", "2026-11-01T10:00:00Z"), s("b", "c2", "2026-11-02T10:00:00Z"), s("c", "c1", "2026-11-03T10:00:00Z")])
    );
    renderWithProviders(<ClassLiveRecordings classId="c1" />);
    const links = await screen.findAllByRole("link", { name: "Xem bản ghi" });
    expect(mockApi.get).toHaveBeenCalledWith("/livestream", { params: { status: "ended", class_id: "c1", page: 1, page_size: 20 } });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/rooms/c/recordings", "/rooms/a/recordings"]);
    expect(screen.queryByText("Buổi b")).toBeNull();
    // Vừa một trang: không có dòng đếm hay "Tải thêm".
    expect(screen.queryByTestId("class-recordings-loaded-count")).toBeNull();
  });

  it("hơn một trang: 'Tải thêm buổi' lấy trang sau của đúng lớp, không còn giới hạn 100 buổi", async () => {
    const many = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) => s(`s${from + i}`, "c1", new Date(Date.UTC(2026, 10, 1) - (from + i) * 86_400_000).toISOString()));
    mockApi.get.mockResolvedValueOnce(page(many(0, 20), 130)).mockResolvedValueOnce(page(many(20, 20), 130));
    renderWithProviders(<ClassLiveRecordings classId="c1" />);
    expect((await screen.findByTestId("class-recordings-loaded-count")).textContent).toBe("Đang hiện 20/130 buổi");
    fireEvent.click(screen.getByRole("button", { name: "Tải thêm buổi" }));
    await waitFor(() => expect(screen.getByTestId("class-recordings-loaded-count").textContent).toBe("Đang hiện 40/130 buổi"));
    expect(mockApi.get.mock.calls[1][1]).toEqual({ params: { status: "ended", class_id: "c1", page: 2, page_size: 20 } });
  });

  it("lớp chưa có buổi live nào kết thúc -> không hiện khối", async () => {
    mockApi.get.mockResolvedValue(page([]));
    const { container } = renderWithProviders(<ClassLiveRecordings classId="c1" />);
    await waitFor(() => expect(mockApi.get).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("ghi rõ giờ bắt đầu và kết thúc (giờ VN), không chỉ in giờ kết thúc không nhãn", async () => {
    mockApi.get.mockResolvedValue(
      page([
        s("x", "c1", "2026-10-19T07:33:00Z", { scheduled_at: "2026-10-19T07:30:00Z", started_at: "2026-10-19T07:30:00Z" }),
        s("y", "c1", "2026-10-16T17:30:00Z", { started_at: "2026-10-16T16:30:00Z" }),
      ])
    );
    renderWithProviders(<ClassLiveRecordings classId="c1" />);
    expect(await screen.findByText("Bắt đầu 19/10/2026 14:30 · Kết thúc 14:33")).toBeTruthy();
    // Qua nửa đêm giờ VN: kết thúc in đủ ngày.
    expect(screen.getByText("Bắt đầu 16/10/2026 23:30 · Kết thúc 17/10/2026 00:30")).toBeTruthy();
  });

  it("buổi không có mốc giờ nào xuống cuối, các buổi còn lại vẫn mới nhất trước", async () => {
    mockApi.get.mockResolvedValue(
      page([{ id: "n", class_id: "c1", title: "Buổi n", status: "ended" }, s("a", "c1", "2026-11-01T10:00:00Z"), s("c", "c1", "2026-11-03T10:00:00Z")])
    );
    renderWithProviders(<ClassLiveRecordings classId="c1" />);
    const links = await screen.findAllByRole("link", { name: "Xem bản ghi" });
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/rooms/c/recordings", "/rooms/a/recordings", "/rooms/n/recordings"]);
  });

  it("sessionTimeLabel: thiếu giờ kết thúc chỉ ghi bắt đầu; thiếu giờ bắt đầu chỉ ghi kết thúc", () => {
    expect(sessionTimeLabel({ scheduled_at: "2026-10-19T07:30:00Z" })).toBe("Bắt đầu 19/10/2026 14:30");
    expect(sessionTimeLabel({ ended_at: "2026-10-19T07:33:00Z" })).toBe("Kết thúc 19/10/2026 14:33");
  });
});
