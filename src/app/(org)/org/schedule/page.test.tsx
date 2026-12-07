/**
 * GD1 W1d: /org/schedule — lịch tổng của tổ chức đang chọn. Cổng theo quyền xem lớp / xếp lịch; khoảng ngày và bộ lọc chi
 * nhánh / phòng / giảng viên nằm trên URL; khoảng tối đa 62 ngày; buổi trùng phòng / trùng giảng viên có huy hiệu và bảng
 * trùng lịch, buổi ở nơi khác chỉ hiện "trùng lịch ở nơi khác".
 */
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api }));
const nav = vi.hoisted(() => {
  let qs = "";
  const listeners = new Set<() => void>();
  return {
    get qs() {
      return qs;
    },
    set(next: string) {
      qs = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
});
vi.mock("next/navigation", async () => {
  const React = await import("react");
  const router = { replace: (url: string) => nav.set(url.split("?")[1] ?? ""), push: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/org/schedule",
    useSearchParams: () => {
      const qs = React.useSyncExternalStore(nav.subscribe, () => nav.qs);
      return React.useMemo(() => new URLSearchParams(qs), [qs]);
    },
  };
});

import OrgSchedulePage from "./page";
import type { OrgScheduleEntry } from "@/services/org-branch.service";
import { useAuthStore } from "@/stores/auth.store";
import { renderWithProviders } from "@/test/utils";
import { isYmd, parseRange } from "./_lib/schedule-range";

const entry = (o: Partial<OrgScheduleEntry> = {}): OrgScheduleEntry => ({
  session_id: "s1-aaaaaaaa",
  class_id: "c1",
  class_name: "Toán 6A",
  session_number: 3,
  date: "2026-12-07",
  day_of_week: 1,
  start_time: "08:00",
  end_time: "09:30",
  status: "scheduled",
  room: { id: "r1", name: "Phòng 101", branch_id: "b1", branch_name: "Cầu Giấy", source: "class" },
  teachers: [{ id: "t1", name: "Nguyễn Lan", role: "primary" }],
  has_conflict: false,
  conflicts: { room: [], teacher: [] },
  ...o,
});

const CLASH_A = entry({
  has_conflict: true,
  conflicts: {
    room: ["s2-bbbbbbbb"],
    teacher: [{ teacher_id: "t1", session_ids: [], other_org_session_ids: ["x-other-org-session"] }],
  },
});
const CLASH_B = entry({
  session_id: "s2-bbbbbbbb",
  class_id: "c2",
  class_name: "Lý 7B",
  session_number: 2,
  start_time: "08:30",
  end_time: "10:00",
  room: { id: "r1", name: "Phòng 101", branch_id: "b1", branch_name: "Cầu Giấy", source: "session" },
  teachers: [{ id: "t2", name: "Trần Bình", role: "primary" }],
  has_conflict: true,
  conflicts: { room: ["s1-aaaaaaaa"], teacher: [] },
});

type RequestConfig = { method: string; url: string; params?: Record<string, string> };

function setup(opts: { permissions?: string[]; entries?: OrgScheduleEntry[]; scheduleError?: { status: number; code: string } } = {}) {
  api.get.mockImplementation(async (url: string) => {
    if (url === "/auth/me/permissions")
      return { data: { message: "ok", data: { permissions: opts.permissions ?? ["ORG_SCHEDULE_MANAGE"] } } };
    throw new Error(`GET không mong đợi: ${url}`);
  });
  api.request.mockImplementation(async (config: RequestConfig) => {
    const ok = (data: unknown) => ({ status: 200, data: { message: "ok", data }, headers: {} });
    if (config.url === "/organizations/org-2/branches" || config.url === "/organizations/org-2/rooms") return ok([]);
    if (config.url === "/organizations/org-2/schedule") return ok({ from: config.params?.from, to: config.params?.to, conflict_count: 0, entries: [] });
    if (config.url === "/organizations/org-1/branches")
      return ok([{ id: "b1", organization_id: "org-1", name: "Cầu Giấy", status: "active", room_count: 2, created_at: "", updated_at: "" }]);
    if (config.url === "/organizations/org-1/rooms")
      return ok([
        { id: "r1", organization_id: "org-1", branch_id: "b1", branch_name: "Cầu Giấy", name: "Phòng 101", status: "active", created_at: "", updated_at: "" },
      ]);
    if (config.url === "/organizations/org-1/schedule") {
      if (opts.scheduleError) return { status: opts.scheduleError.status, data: { message: "x", ...opts.scheduleError }, headers: {} };
      const entries = (opts.entries ?? [entry()]).filter(
        (e) => !config.params?.teacher_id || e.teachers.some((t) => t.id === config.params?.teacher_id)
      );
      return ok({ from: config.params?.from, to: config.params?.to, conflict_count: entries.filter((e) => e.has_conflict).length, entries });
    }
    throw new Error(`request không mong đợi: ${config.method} ${config.url}`);
  });
}

const scheduleCalls = () =>
  api.request.mock.calls.map(([c]) => c as RequestConfig).filter((c) => c.url === "/organizations/org-1/schedule");

describe("/org/schedule", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.request.mockReset();
    nav.set("");
    useAuthStore.setState({
      sessionStatus: "authenticated",
      isAuthenticated: true,
      user: { id: "u-1" } as never,
      activeUnifiedRole: { id: "ur-1", type: "organization", role_name: "ORG_ACADEMIC", organization_id: "org-1", display_name: "Giáo vụ" },
      activeOrg: { id: "org-1" } as never,
    });
  });

  it("không có quyền xem lớp / xếp lịch: báo không có quyền, không gọi lịch, không lộ mã quyền", async () => {
    setup({ permissions: ["ORG_BRANCHES_MANAGE"] });
    renderWithProviders(<OrgSchedulePage />);
    expect(await screen.findByText("Bạn không có quyền xem lịch tổng")).toBeTruthy();
    expect(scheduleCalls()).toHaveLength(0);
    expect(screen.queryByText(/ORG_/)).toBeNull();
  });

  it("buổi có giảng viên đã duyệt nghỉ mà chưa có người dạy thay: gắn nhãn trên dòng và cạnh tên giảng viên", async () => {
    nav.set("from=2026-12-07&to=2026-12-13");
    setup({
      entries: [
        entry({
          teacher_absent: true,
          teachers: [{ id: "t1", name: "Nguyễn Lan", role: "primary", absent: true }],
        }),
      ],
    });
    renderWithProviders(<OrgSchedulePage />);
    const row = (await screen.findByText("Toán 6A")).closest("li")!;
    expect(within(row).getByText("Giảng viên nghỉ, chưa có người dạy thay")).toBeTruthy();
    expect(within(row).getByText(/Nguyễn Lan \(đã duyệt nghỉ\)/)).toBeTruthy();
  });

  it("khoảng ngày và bộ lọc đọc từ URL, gửi đúng tham số", async () => {
    nav.set("from=2026-12-07&to=2026-12-13&branch_id=b1&room_id=r1&teacher_id=t1");
    setup();
    renderWithProviders(<OrgSchedulePage />);
    expect(await screen.findByText("Toán 6A")).toBeTruthy();
    expect(scheduleCalls().map((c) => c.params)).toContainEqual({
      from: "2026-12-07",
      to: "2026-12-13",
      branch_id: "b1",
      room_id: "r1",
      teacher_id: "t1",
    });
    expect(screen.getByText("Thứ Hai, 07/12/2026")).toBeTruthy();
    expect(screen.getByText(/Cầu Giấy · Phòng 101 \(phòng của lớp\)/)).toBeTruthy();
  });

  it("không có from/to: mặc định một tuần từ thứ Hai; tuần sau ghi lên URL", async () => {
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgSchedulePage />);
    await waitFor(() => expect(scheduleCalls().length).toBeGreaterThan(0));
    const first = scheduleCalls()[0].params!;
    expect(new Date(`${first.from}T00:00:00Z`).getUTCDay()).toBe(1);
    expect((Date.parse(first.to) - Date.parse(first.from)) / 86_400_000).toBe(6);
    await user.click(screen.getByRole("button", { name: "Khoảng sau" }));
    const qs = new URLSearchParams(nav.qs);
    expect((Date.parse(qs.get("from")!) - Date.parse(first.from)) / 86_400_000).toBe(7);
  });

  it("đổi chi nhánh ghi lên URL; giữ phòng thuộc chi nhánh đó", async () => {
    nav.set("from=2026-12-07&to=2026-12-13&room_id=r1");
    setup();
    const user = userEvent.setup();
    renderWithProviders(<OrgSchedulePage />);
    await screen.findByText("Toán 6A");
    await user.click(screen.getByRole("combobox", { name: "Chi nhánh" }));
    await user.click(await screen.findByRole("option", { name: "Cầu Giấy" }));
    const qs = new URLSearchParams(nav.qs);
    expect(qs.get("branch_id")).toBe("b1");
    expect(qs.get("room_id")).toBe("r1");
  });

  it("khoảng quá 62 ngày: báo lỗi, không gọi API", async () => {
    nav.set("from=2026-12-01&to=2027-02-15");
    setup();
    renderWithProviders(<OrgSchedulePage />);
    expect(await screen.findByText(/tối đa 62 ngày/)).toBeTruthy();
    expect(scheduleCalls()).toHaveLength(0);
  });

  it("trùng lịch: huy hiệu trên dòng, bảng trùng lịch nêu buổi trùng phòng và trùng ở nơi khác (không lộ id)", async () => {
    nav.set("from=2026-12-07&to=2026-12-13");
    setup({ entries: [CLASH_A, CLASH_B] });
    renderWithProviders(<OrgSchedulePage />);
    const panel = await screen.findByRole("region", { name: /Trùng lịch \(2 buổi\)/ });
    expect(within(panel).getAllByText(/Trùng phòng Cầu Giấy · Phòng 101/)).toHaveLength(2);
    expect(within(panel).getAllByRole("link", { name: "Lý 7B · Buổi 2 · 07/12 08:30–10:00" }).length).toBeGreaterThan(0);
    expect(within(panel).getByText(/Giảng viên Nguyễn Lan trùng với:/).textContent).toContain("trùng lịch ở nơi khác");
    expect(screen.queryByText(/x-other-org-session/)).toBeNull();
    const row = document.getElementById("session-s1-aaaaaaaa")!;
    expect(within(row).getByText("Trùng phòng")).toBeTruthy();
    expect(within(row).getByText("Trùng giảng viên")).toBeTruthy();
    expect(screen.getByText(/2 buổi học · 2 buổi trùng lịch/)).toBeTruthy();
  });

  it("không có trùng lịch: không có bảng trùng lịch", async () => {
    nav.set("from=2026-12-07&to=2026-12-13");
    setup();
    renderWithProviders(<OrgSchedulePage />);
    expect(await screen.findByText(/1 buổi học · không có trùng lịch/)).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Trùng lịch/ })).toBeNull();
  });

  it("lỗi khoảng ngày từ máy chủ: câu tiếng Việt", async () => {
    nav.set("from=2026-12-07&to=2026-12-13");
    setup({ scheduleError: { status: 400, code: "ERR_SCHEDULE_RANGE_INVALID" } });
    renderWithProviders(<OrgSchedulePage />);
    expect(await screen.findByText(/Khoảng ngày không hợp lệ/)).toBeTruthy();
  });

  it("ô lọc giảng viên lấy từ lịch không lọc giảng viên: đang lọc một người vẫn chọn được người khác", async () => {
    nav.set("from=2026-12-07&to=2026-12-13&teacher_id=t1");
    setup({ entries: [entry(), CLASH_B] });
    const user = userEvent.setup();
    renderWithProviders(<OrgSchedulePage />);
    expect(await screen.findByText("Toán 6A")).toBeTruthy();
    expect(screen.queryByText("Lý 7B")).toBeNull();
    await user.click(screen.getByRole("combobox", { name: "Giảng viên" }));
    expect(await screen.findByRole("option", { name: "Trần Bình" })).toBeTruthy();
    expect(scheduleCalls().some((c) => !c.params?.teacher_id)).toBe(true);
  });

  it("đổi tổ chức: không gọi lịch của tổ chức mới với bộ lọc của tổ chức cũ, URL được xoá", async () => {
    nav.set("from=2026-12-07&to=2026-12-13&branch_id=b1&room_id=r1");
    setup();
    renderWithProviders(<OrgSchedulePage />);
    await screen.findByText("Toán 6A");
    act(() => {
      useAuthStore.setState({
        activeUnifiedRole: { id: "ur-2", type: "organization", role_name: "ORG_ACADEMIC", organization_id: "org-2", display_name: "Giáo vụ" },
        activeOrg: { id: "org-2" } as never,
      });
    });
    await waitFor(() => expect(nav.qs).toBe(""));
    await waitFor(() =>
      expect(api.request.mock.calls.some(([c]) => (c as RequestConfig).url === "/organizations/org-2/schedule")).toBe(true)
    );
    const org2 = api.request.mock.calls.map(([c]) => c as RequestConfig).filter((c) => c.url === "/organizations/org-2/schedule");
    for (const c of org2) {
      expect(c.params?.branch_id).toBeUndefined();
      expect(c.params?.room_id).toBeUndefined();
    }
  });

  it("ngày không có thật hoặc năm đang gõ dở bị bỏ qua", () => {
    expect(isYmd("2026-02-31")).toBe(false);
    expect(isYmd("0002-12-07")).toBe(false);
    expect(isYmd("2026-02-28")).toBe(true);
    const now = new Date("2026-12-09T03:00:00Z");
    expect(parseRange("2026-02-31", null, now)).toEqual({ from: "2026-12-07", to: "2026-12-13" });
  });
});
