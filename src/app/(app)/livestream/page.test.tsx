/**
 * A-08: trang danh sách buổi livestream của học viên. Giờ hiển thị theo giờ Việt Nam (không lệch 7 giờ),
 * nút "Vào phòng" theo cửa sổ vào phòng của backend (liveRoomEntry), trạng thái bằng tiếng Việt. Hai tab theo ?tab= ("Sắp diễn ra" mặc định, đang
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
import { renderWithProviders, clickTab } from "@/test/utils";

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

/** Giả GET /livestream: lọc theo `status` (có thể nhiều trạng thái cách nhau bằng dấu phẩy) như backend. */
function mockSessions(data: Record<string, unknown>[]) {
  mockApi.get.mockImplementation(async (_url: string, cfg?: { params?: { status?: string } }) => {
    const wanted = String(cfg?.params?.status ?? "").split(",").filter(Boolean);
    const rows = wanted.length ? data.filter((x) => wanted.includes(String(x.status ?? ""))) : data;
    return { data: { data: rows, total: rows.length, page: 1, page_size: 50 } };
  });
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
  it("tab Sắp diễn ra (mặc định): đang live lên đầu có 'Vào phòng', buổi sắp tới có tên lớp, giờ VN đúng và nhãn bắt đầu", async () => {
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
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Buổi đang diễn ra", "Live hỏi đáp Next.js"]);
    // Tab mặc định không lẫn buổi đã kết thúc; chỉ buổi đang live có nút Vào phòng.
    expect(screen.queryByText("Buổi đã xong")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Vào phòng/ }).getAttribute("href")).toBe("/rooms/now");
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

  it("'Vào phòng' theo cửa sổ vào phòng của backend: từ 15 phút trước giờ bắt đầu và cả khi quá giờ, không phải chỉ khi live", async () => {
    mockSessions([
      { ...base, id: "w1", title: "Còn 14 phút", status: "scheduled", scheduled_at: "2026-10-03T10:14:00+07:00" },
      { ...base, id: "w2", title: "Còn 16 phút", status: "scheduled", scheduled_at: "2026-10-03T10:16:00+07:00" },
      { ...base, id: "w3", title: "Quá giờ chưa mở", status: "scheduled", scheduled_at: "2026-10-03T09:30:00+07:00" },
    ]);
    renderWithProviders(<StudentLivestreamPage />);
    await screen.findByText("Còn 16 phút");
    const links = screen.getAllByRole("link", { name: /Vào phòng/ }).map((l) => l.getAttribute("href"));
    expect(links.sort()).toEqual(["/rooms/w1", "/rooms/w3"]);
    // Buổi còn 14 phút vừa có nhãn đếm ngược vừa có nút vào.
    expect(screen.getByText("Bắt đầu sau 14 phút")).toBeTruthy();
    expect(screen.getByText("Bắt đầu sau 16 phút")).toBeTruthy();
  });

  it("mỗi tab một truy vấn theo status; số trên tab là tổng của truy vấn, không phải số buổi đã tải", async () => {
    const ended = (i: number) => ({ ...base, id: `e${i}`, title: `Buổi cũ ${i}`, status: "ended", scheduled_at: "2026-09-20T19:00:00+07:00" });
    mockApi.get.mockImplementation(async (_url: string, cfg?: { params?: { status?: string } }) => {
      if (cfg?.params?.status === "live,scheduled") {
        return { data: { data: [{ ...base, id: "u1", title: "Buổi sắp tới", status: "scheduled", scheduled_at: "2026-10-05T20:30:00+07:00" }], total: 1, page: 1, page_size: 50 } };
      }
      return { data: { data: Array.from({ length: 50 }, (_, i) => ended(i)), total: 85, page: 1, page_size: 50 } };
    });
    renderWithProviders(<StudentLivestreamPage />);
    expect(await screen.findByText("Buổi sắp tới")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Sắp diễn ra (1)" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Đã kết thúc (85)" })).toBeTruthy();
    const statuses = mockApi.get.mock.calls.map((c) => (c[1] as { params: { status: string } }).params.status).sort();
    expect(statuses).toEqual(["ended,cancelled", "live,scheduled"]);
  });

  it("buổi đang live nằm ở trang 2 của tab Sắp diễn ra vẫn được tải và lên đầu danh sách", async () => {
    const sched = (i: number) => ({ ...base, id: `p${i}`, title: `Buổi hẹn ${i}`, status: "scheduled", scheduled_at: `2026-11-${String(10 + (i % 15)).padStart(2, "0")}T20:00:00+07:00` });
    mockApi.get.mockImplementation(async (_url: string, cfg?: { params?: { status?: string; page?: number } }) => {
      if (cfg?.params?.status !== "live,scheduled") return { data: { data: [], total: 0, page: 1, page_size: 50 } };
      if (cfg.params.page === 2) {
        return { data: { data: [{ ...base, id: "live2", title: "Buổi live ở trang 2", status: "live", scheduled_at: "2026-10-03T09:00:00+07:00" }], total: 51, page: 2, page_size: 50 } };
      }
      return { data: { data: Array.from({ length: 50 }, (_, i) => sched(i)), total: 51, page: 1, page_size: 50 } };
    });
    renderWithProviders(<StudentLivestreamPage />);
    expect(await screen.findByText("Buổi live ở trang 2")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 })[0].textContent).toBe("Buổi live ở trang 2");
    expect(screen.getByRole("tab", { name: "Sắp diễn ra (51)" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Tải thêm buổi" })).toBeNull();
  });

  it("tab Đã kết thúc (?tab=past): dòng gọn có 'Xem bản ghi', không có 'Vào phòng'; bản huỷ chỉ có nhãn", async () => {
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
    expect(screen.queryByRole("link", { name: /Vào phòng/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Xem bản ghi" }).getAttribute("href")).toBe("/rooms/old/recordings");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText("Đã huỷ")).toBeTruthy();
  });

  it("bấm tab ghi ?tab= vào URL; thẻ không có tên lớp thì ẩn dòng lớp, không hiện id", async () => {
    mockSessions([{ ...base, class_id: "class-uuid-123", id: "s1", title: "Buổi A", status: "scheduled", scheduled_at: "2026-10-05T20:30:00+07:00" }]);
    const { container } = renderWithProviders(<StudentLivestreamPage />);
    await screen.findByText("Buổi A");
    expect(container.textContent).not.toContain("class-uuid-123");
    clickTab(screen.getByRole("tab", { name: /Đã kết thúc/ }));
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
  it("tab Đã kết thúc phân trang 20 buổi: nói rõ đã tải bao nhiêu trên tổng, 'Tải thêm' tới khi đủ, bỏ trùng khi danh sách bị đẩy lùi", async () => {
    const ended = (i: number) => ({
      ...base,
      id: `e${i}`,
      title: `Buổi cũ ${i}`,
      status: "ended",
      scheduled_at: new Date(Date.UTC(2026, 8, 1, 12) + i * 3_600_000).toISOString(),
    });
    // 110 buổi, mới nhất trước. Từ trang 2 mỗi trang lặp lại buổi cuối của trang trước (danh sách bị đẩy lùi một chỗ).
    const all = Array.from({ length: 110 }, (_, k) => ended(110 - k));
    mockApi.get.mockImplementation(async (_url: string, cfg?: { params?: { status?: string; page?: number; page_size?: number } }) => {
      if (cfg?.params?.status !== "ended,cancelled") return { data: { data: [], total: 0, page: 1, page_size: 50 } };
      const page = cfg.params.page ?? 1;
      const size = cfg.params.page_size ?? 20;
      const start = (page - 1) * size - (page > 1 ? 1 : 0);
      return { data: { data: all.slice(start, start + size), total: 110, page, page_size: size } };
    });
    nav.search = "tab=past";
    renderWithProviders(<StudentLivestreamPage />);

    // Trang đầu chỉ 20 dòng (không đổ cả trăm buổi ra một lúc).
    expect(await screen.findByText("Buổi cũ 110")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Xem bản ghi" })).toHaveLength(20);
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 20/110 buổi");
    expect(mockApi.get).toHaveBeenCalledWith("/livestream", { params: { status: "ended,cancelled", page: 1, page_size: 20 } });

    fireEvent.click(screen.getByRole("button", { name: "Tải thêm buổi" }));
    expect(await screen.findByText("Buổi cũ 91")).toBeTruthy();
    expect(screen.getAllByText("Buổi cũ 91")).toHaveLength(1);
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 39/110 buổi");
    expect(mockApi.get).toHaveBeenCalledWith("/livestream", { params: { status: "ended,cancelled", page: 2, page_size: 20 } });

    // Bấm tới khi hết nút: đủ 110 buổi sau 6 trang.
    for (let i = 0; i < 4; i++) {
      fireEvent.click(await screen.findByRole("button", { name: "Tải thêm buổi" }));
      await waitFor(() => expect(mockApi.get).toHaveBeenCalledWith("/livestream", expect.objectContaining({ params: expect.objectContaining({ page: i + 3 }) })));
    }
    expect(await screen.findByText("Buổi cũ 1")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Tải thêm buổi" })).toBeNull());
    expect(screen.getByTestId("livestream-loaded-count").textContent).toBe("Đang hiện 110/110 buổi");
    expect(mockApi.get.mock.calls.filter((c) => (c[1] as { params: { status: string } }).params.status === "ended,cancelled")).toHaveLength(6);
  });
});
