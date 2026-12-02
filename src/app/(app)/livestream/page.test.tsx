/**
 * A-08: trang danh sách buổi livestream của học viên. Giờ hiển thị theo giờ Việt Nam (không lệch 7 giờ),
 * chỉ buổi đang live mới có nút "Vào lớp", trạng thái bằng tiếng Việt. Hai tab theo ?tab= ("Sắp diễn ra" mặc định, đang
 * live lên đầu; "Đã kết thúc" dạng dòng gọn + bản ghi), thẻ có tên lớp và đếm ngược. Đồng hồ ghim ở 10:00 giờ VN
 * thứ Sáu 03/10/2026 (chỉ giả `Date`).
 */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  usePathname: () => "/livestream",
  useSearchParams: () => new URLSearchParams(nav.search),
}));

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

beforeEach(() => {
  resetMockApi();
  nav.search = "";
  nav.replace.mockClear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-03T03:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("StudentLivestreamPage", () => {
  it("tab Sắp diễn ra (mặc định): đang live lên đầu có 'Vào lớp', buổi sắp tới có tên lớp, giờ VN đúng và nhãn bắt đầu", async () => {
    mockSessions([
      { ...base, id: "soon", title: "Live hỏi đáp Next.js", class_name: "Lớp ReactJS K12", status: "scheduled", scheduled_at: "2026-10-05T20:30:00+07:00", scheduled_end_at: "2026-10-05T22:00:00+07:00", location: "Phòng A101" },
      { ...base, id: "now", title: "Buổi đang diễn ra", status: "live", scheduled_at: "2026-10-03T09:00:00+07:00" },
      { ...base, id: "old", title: "Buổi đã xong", status: "ended", scheduled_at: "2026-09-20T19:00:00+07:00" },
    ]);
    renderWithProviders(<StudentLivestreamPage />);

    expect(await screen.findByText("Live hỏi đáp Next.js")).toBeTruthy();
    expect(screen.getByText(/20:30 – 22:00/)).toBeTruthy();
    expect(screen.getByText("Phòng A101")).toBeTruthy();
    expect(screen.getByText("Lớp ReactJS K12")).toBeTruthy();
    expect(screen.getByText("Đang trực tiếp")).toBeTruthy();
    expect(screen.getByText("Bắt đầu T2 05/10 20:30")).toBeTruthy();
    // Đang live lên đầu danh sách.
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Buổi đang diễn ra", "Live hỏi đáp Next.js"]);
    // Tab mặc định không lẫn buổi đã kết thúc; chỉ buổi đang live có nút Vào lớp.
    expect(screen.queryByText("Buổi đã xong")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Vào lớp/ }).getAttribute("href")).toBe("/rooms/now");
    expect(screen.getByRole("tab", { name: "Sắp diễn ra (2)" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Đã kết thúc (1)" })).toBeTruthy();
  });

  it("buổi bắt đầu trong 24 giờ: 'Bắt đầu sau 6 giờ 20 phút'; quá giờ mà chưa bắt đầu thì báo chờ giảng viên", async () => {
    mockSessions([
      { ...base, id: "s1", title: "Buổi tối nay", status: "scheduled", scheduled_at: "2026-10-03T16:20:00+07:00" },
      { ...base, id: "s2", title: "Buổi trễ giờ", status: "scheduled", scheduled_at: "2026-10-03T09:00:00+07:00" },
    ]);
    renderWithProviders(<StudentLivestreamPage />);
    expect(await screen.findByText("Bắt đầu sau 6 giờ 20 phút")).toBeTruthy();
    expect(screen.getByText("Đã đến giờ · chờ giảng viên bắt đầu")).toBeTruthy();
    expect(screen.queryByText("Chưa bắt đầu")).toBeNull();
  });

  it("tab Đã kết thúc (?tab=past): dòng gọn có 'Xem bản ghi', không có 'Vào lớp'; bản huỷ chỉ có nhãn", async () => {
    nav.search = "tab=past";
    mockSessions([
      { ...base, id: "now", title: "Buổi đang diễn ra", status: "live", scheduled_at: "2026-10-03T09:00:00+07:00" },
      { ...base, id: "old", title: "Buổi đã xong", class_name: "Lớp Python K3", status: "ended", scheduled_at: "2026-09-20T19:00:00+07:00" },
      { ...base, id: "gone", title: "Buổi bị huỷ", status: "cancelled", scheduled_at: "2026-09-21T19:00:00+07:00" },
    ]);
    renderWithProviders(<StudentLivestreamPage />);

    expect(await screen.findByText("Buổi đã xong")).toBeTruthy();
    expect(screen.getByText(/Lớp Python K3/)).toBeTruthy();
    expect(screen.queryByText("Buổi đang diễn ra")).toBeNull();
    expect(screen.queryByRole("link", { name: /Vào lớp/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Xem bản ghi" }).getAttribute("href")).toBe("/rooms/old/recordings");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Đã huỷ")).toBeTruthy();
  });

  it("bấm tab ghi ?tab= vào URL; thẻ không có tên lớp thì ẩn dòng lớp, không hiện id", async () => {
    mockSessions([{ ...base, class_id: "class-uuid-123", id: "s1", title: "Buổi A", status: "scheduled", scheduled_at: "2026-10-05T20:30:00+07:00" }]);
    const { container } = renderWithProviders(<StudentLivestreamPage />);
    await screen.findByText("Buổi A");
    expect(container.textContent).not.toContain("class-uuid-123");
    fireEvent.click(screen.getByRole("tab", { name: /Đã kết thúc/ }));
    expect(nav.replace).toHaveBeenCalledWith("/livestream?tab=past", { scroll: false });
  });

  it("tab Sắp diễn ra trống nhưng có buổi đã kết thúc: báo trống trong tab, tab kia vẫn còn", async () => {
    mockSessions([{ ...base, id: "old", title: "Buổi đã xong", status: "ended", scheduled_at: "2026-09-20T19:00:00+07:00" }]);
    renderWithProviders(<StudentLivestreamPage />);
    expect(await screen.findByText("Chưa có buổi nào sắp diễn ra")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Đã kết thúc (1)" })).toBeTruthy();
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
    nav.search = "tab=past";
    renderWithProviders(<StudentLivestreamPage />);

    expect(await screen.findByText("Buổi cũ 110")).toBeTruthy();
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 50/110 buổi");
    expect(mockApi.get.mock.calls[0][1]).toEqual({ params: { page: 1, page_size: 50 } });

    fireEvent.click(screen.getByRole("button", { name: "Tải thêm buổi" }));
    expect(await screen.findByText("Buổi cũ 12")).toBeTruthy();
    expect(screen.getAllByText("Buổi cũ 61")).toHaveLength(1);
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 99/110 buổi");
    expect(mockApi.get.mock.calls[1][1]).toEqual({ params: { page: 2, page_size: 50 } });

    fireEvent.click(screen.getByRole("button", { name: "Tải thêm buổi" }));
    expect(await screen.findByText("Buổi cũ 1")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Tải thêm buổi" })).toBeNull());
    expect(mockApi.get).toHaveBeenCalledTimes(3);
  });
});
