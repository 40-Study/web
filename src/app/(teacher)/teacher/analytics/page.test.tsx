/**
 * B-01 (QA hồi quy 03/10): nhập Session ID hợp lệ làm trang Thống kê crash vì web đọc trường backend
 * không có (`join_timeline.map`). Test dùng ĐÚNG hình dạng phản hồi của dto.AnalyticsResponseDTO và
 * dto.ParticipantAnalyticsDTO; đọc lại trường cũ thì test ĐỎ.
 *
 * Q3-24: giảng viên chọn buổi học từ danh sách của mình thay vì gõ tay Session ID.
 */

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});

import TeacherAnalyticsPage from "./page";
import { useAuthStore } from "@/stores/auth.store";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { clickTab, renderWithProviders } from "@/test/utils";

const SESSION = "83868f4c-be86-42e9-90db-9e4b57d4fefe";
const OLDER_SESSION = "11111111-aaaa-bbbb-cccc-222222222222";

const LIVE_SESSIONS = [
  { id: OLDER_SESSION, title: "Buổi cũ", status: "ended", scheduled_at: "2026-09-01T12:00:00+07:00", created_at: "2026-08-30T00:00:00Z" },
  { id: SESSION, title: "Giải thuật cơ bản", status: "ended", scheduled_at: "2026-10-01T19:00:00+07:00", created_at: "2026-09-30T00:00:00Z" },
  { id: "33333333", title: "Chưa diễn ra", status: "scheduled", scheduled_at: "2026-12-01T19:00:00+07:00", created_at: "2026-11-01T00:00:00Z" },
];

beforeEach(() => {
  resetMockApi();
  useAuthStore.setState({ user: { id: "teacher-1" } as never });
});
afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.setState({ user: null });
});

function mockBackend(analytics: unknown, participants: unknown) {
  mockApi.get.mockImplementation((url: string) => {
    if (url === "/livestream") return Promise.resolve({ data: { data: LIVE_SESSIONS, total: 3, page: 1, page_size: 100 } });
    return Promise.resolve(url.startsWith("/analytics/livestream/") ? envelope(analytics) : envelope(participants));
  });
}

async function pick(title: RegExp | string) {
  // Trigger bị disabled tới khi danh sách tải xong; Radix chỉ dựng các mục khi mở nên phải chờ trigger bật rồi mới bấm.
  const trigger = (await screen.findByRole("combobox", { name: /Chọn buổi học/ })) as HTMLButtonElement;
  await waitFor(() => expect(trigger.disabled).toBe(false));
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("option", { name: title }));
}

/** Trang mở ở tab Tổng quan; các test dưới đây là của tab "Buổi học trực tiếp". */
async function renderLivePage() {
  const view = renderWithProviders(<TeacherAnalyticsPage />);
  clickTab(await screen.findByRole("tab", { name: "Buổi học trực tiếp" }));
  return view;
}

describe("TeacherAnalyticsPage", () => {
  it("chọn buổi từ danh sách (không còn ô gõ Session ID) và hiện số liệu theo tên trường của backend", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    mockBackend(
      { session_id: SESSION, peak_viewers: 7, total_viewers: 12, total_messages: 5, avg_watch_time_secs: 125 },
      { session_id: SESSION, active_count: 2, total_joined: 9, by_role: { teacher: 1, student: 8 } },
    );
    await renderLivePage();
    expect(screen.queryByPlaceholderText("Nhập Session ID...")).toBeNull();

    await pick(/Giải thuật cơ bản/);

    expect(await screen.findByText("Tổng lượt xem")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("2 phút 5 giây")).toBeTruthy();
    expect(screen.getByText("Thời gian xem trung bình")).toBeTruthy();
    expect(screen.getByText("Học viên")).toBeTruthy();
    expect(screen.getByText("8")).toBeTruthy();
    expect(mockApi.get.mock.calls.some((c) => String(c[0]) === `/analytics/livestream/${SESSION}`)).toBe(true);
    expect(errors.mock.calls.some((c) => String(c[0]).includes("Cannot read properties"))).toBe(false);
  });

  it("danh sách chỉ có buổi đã/đang diễn ra của mình, lọc theo host_id; buổi sắp diễn ra không có để chọn", async () => {
    mockBackend({ session_id: SESSION }, { session_id: SESSION });
    await renderLivePage();
    const trigger = (await screen.findByRole("combobox", { name: /Chọn buổi học/ })) as HTMLButtonElement;
    await waitFor(() => expect(trigger.disabled).toBe(false));
    fireEvent.click(trigger);

    expect(await screen.findByRole("option", { name: /Giải thuật cơ bản/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Chưa diễn ra/ })).toBeNull();
    const listCall = mockApi.get.mock.calls.find((c) => c[0] === "/livestream");
    expect(listCall?.[1]).toMatchObject({ params: { host_id: "teacher-1" } });
  });

  it("buổi chưa có số liệu (backend trả toàn số 0 / thiếu trường) vẫn hiển thị, không crash", async () => {
    mockBackend({ session_id: SESSION }, { session_id: SESSION, active_count: 0, total_joined: 0 });
    await renderLivePage();
    await pick(/Giải thuật cơ bản/);

    expect(await screen.findByText("Tổng lượt xem")).toBeTruthy();
    expect(screen.getByText("Chưa có ai tham gia buổi học này.")).toBeTruthy();
  });

  it("backend từ chối số liệu của buổi (403/404) hiện thông báo thay vì trang trống", async () => {
    mockApi.get.mockImplementation((url: string) =>
      url === "/livestream"
        ? Promise.resolve({ data: { data: LIVE_SESSIONS, total: 3, page: 1, page_size: 100 } })
        : Promise.reject(Object.assign(new Error("Request failed"), { response: { status: 404 } })),
    );
    await renderLivePage();
    await pick(/Giải thuật cơ bản/);

    expect(await screen.findByText(/Không thể tải thống kê|Không tìm thấy dữ liệu/)).toBeTruthy();
  });

  it("chưa có buổi học nào: nói rõ thay vì bắt nhập ID", async () => {
    mockApi.get.mockResolvedValue({ data: { data: [], total: 0, page: 1, page_size: 100 } });
    await renderLivePage();
    expect(await screen.findByText("Chưa có buổi học nào để xem thống kê")).toBeTruthy();
  });

  // Q9-T-03: lỗi tải danh sách buổi từng hiện CẢ "Chưa có buổi học nào..." LẪN câu lỗi, không có nút thử lại.
  it("danh sách buổi lỗi: một câu lỗi + Thử lại, không kèm câu 'Chưa có buổi học nào'; Thử lại gọi lại API", async () => {
    let calls = 0;
    mockApi.get.mockImplementation((url: string) => {
      if (url === "/livestream") {
        calls += 1;
        return calls === 1
          ? Promise.reject(Object.assign(new Error("Request failed"), { response: { status: 500 } }))
          : Promise.resolve({ data: { data: LIVE_SESSIONS, total: 3, page: 1, page_size: 100 } });
      }
      return Promise.resolve(envelope({}));
    });
    await renderLivePage();

    expect(await screen.findByText("Không tải được danh sách buổi học.")).toBeTruthy();
    expect(screen.queryByText(/Chưa có buổi học nào/)).toBeNull();
    expect(screen.queryByText(/Chưa có dữ liệu thống kê/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(calls).toBe(2));
    expect(await screen.findAllByText(/Chọn buổi học/)).not.toHaveLength(0);
    expect(screen.queryByText("Không tải được danh sách buổi học.")).toBeNull();
  });
  // Review M1: refetch nền lỗi khi ĐÃ có danh sách thì không được bật hộp lỗi (chỉ lỗi khi chưa có dữ liệu cũ).
  it("refetch danh sách lỗi nhưng đã có dữ liệu cũ: không hiện hộp lỗi, vẫn chọn được buổi", async () => {
    let calls = 0;
    mockApi.get.mockImplementation((url: string) => {
      if (url === "/livestream") {
        calls += 1;
        return calls === 1
          ? Promise.resolve({ data: { data: LIVE_SESSIONS, total: 3, page: 1, page_size: 100 } })
          : Promise.reject(Object.assign(new Error("Request failed"), { response: { status: 500 } }));
      }
      return Promise.resolve(envelope({}));
    });
    const { queryClient } = await renderLivePage();
    expect(await screen.findAllByText(/Chọn buổi học/)).not.toHaveLength(0);

    await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes("list") }).catch(() => {});
    await waitFor(() => expect(calls).toBe(2));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("Không tải được danh sách buổi học.")).toBeNull();
    expect(screen.getByText(/Chưa có dữ liệu thống kê/)).toBeTruthy();
    // Q10 #148 H1: giữ danh sách nhưng PHẢI báo + cho "Thử lại" (trước đây im lặng).
    expect(await screen.findByText(/Không làm mới được danh sách buổi học/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    await pick(/Giải thuật cơ bản/);
  });

  it("danh sách rỗng thật (đã tải) + refetch lỗi: không hiện hộp lỗi, vẫn là trạng thái rỗng", async () => {
    let calls = 0;
    mockApi.get.mockImplementation((url: string) => {
      if (url === "/livestream") {
        calls += 1;
        return calls === 1
          ? Promise.resolve({ data: { data: [], total: 0, page: 1, page_size: 100 } })
          : Promise.reject(Object.assign(new Error("Request failed"), { response: { status: 500 } }));
      }
      return Promise.resolve(envelope({}));
    });
    const { queryClient } = await renderLivePage();
    expect(await screen.findByText("Chưa có buổi học nào để xem thống kê")).toBeTruthy();

    await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes("list") }).catch(() => {});
    await waitFor(() => expect(calls).toBe(2));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Chưa có buổi học nào để xem thống kê")).toBeTruthy();
    // Q10 #148 H1/L2: danh sách rỗng đã cache vẫn là dữ liệu, lỗi refetch vẫn phải báo.
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Không làm mới được danh sách buổi học"));
  });
});

describe("TeacherAnalyticsPage — tab", () => {
  it("mở ở Tổng quan; giữ ba góc nhìn chi tiết (buổi học, bài kiểm tra, video) làm tab", async () => {
    mockApi.get.mockImplementation((url: string) =>
      Promise.resolve(url === "/teacher/analytics/overview" ? { data: { data: {} } } : { data: { data: [] } }),
    );
    renderWithProviders(<TeacherAnalyticsPage />);
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Tổng quan", "Buổi học trực tiếp", "Bài kiểm tra", "Video bài học"]);
    expect(screen.getByRole("tab", { name: "Tổng quan" }).getAttribute("aria-selected")).toBe("true");
  });
});
