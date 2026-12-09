// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OrgTimesheetsPage from "@/app/(org)/org/timesheets/page";
import TeacherTimesheetsPage from "@/app/(teacher)/teacher/timesheets/page";
import { ApiError } from "@/lib/errors";
import { currentTimesheetMonth } from "@/lib/timesheets";
import { orgTimesheetService } from "@/services/org-timesheet.service";
import type { TimesheetRow } from "@/types/org-timesheet";

const state = vi.hoisted(() => ({
  canWrite: true,
  access: "allowed",
  sessionStatus: "authenticated",
  user: { id: "user" },
  activeUnifiedRole: { id: "role" },
  activeOrg: { id: "org" },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/org/timesheets",
  useSearchParams: () => new URLSearchParams("month=2020-10"),
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: (select: (value: typeof state) => unknown) => select(state),
}));

vi.mock("@/hooks/queries/use-org-permissions", () => ({
  useOrgPageAccess: () => ({
    role: { orgId: "org" },
    perms: { refetch: vi.fn() },
    access: state.access,
    can: () => state.canWrite,
  }),
}));

vi.mock("@/services/org-timesheet.service", () => ({
  orgTimesheetService: {
    list: vi.fn(),
    approve: vi.fn(),
    organizations: vi.fn(),
    mine: vi.fn(),
    confirm: vi.fn(),
  },
}));

const row: TimesheetRow = {
  id: "row",
  organization_id: "org",
  teacher_id: "teacher",
  teacher_name: "Nguyễn Văn A",
  month: "2020-10",
  sessions_count: 2,
  substitute_sessions: 1,
  taught_minutes: 90,
  attendance_sessions: 2,
  live_sessions: 1,
  live_minutes: 20,
  status: "confirmed",
  persisted: true,
};

function mount(page: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}

beforeEach(() => {
  vi.resetAllMocks();
  state.canWrite = true;
  state.access = "allowed";
});

afterEach(cleanup);

describe("Bảng công", () => {
  it("đổi tháng đúng lúc 00:00 giờ Việt Nam", () => {
    expect(currentTimesheetMonth(new Date("2026-10-31T16:59:59Z"))).toBe("2026-10");
    expect(currentTimesheetMonth(new Date("2026-10-31T17:00:00Z"))).toBe("2026-11");
  });

  it("chặn truy cập trực tiếp khi thiếu quyền và không gọi API bảng công", () => {
    state.access = "denied";
    mount(<OrgTimesheetsPage />);
    expect(screen.getByRole("alert").textContent).toContain("không có quyền");
    expect(orgTimesheetService.list).not.toHaveBeenCalled();
  });

  it("cho quyền chỉ xem đọc chi tiết nhưng ẩn các thao tác ghi", async () => {
    state.canWrite = false;
    vi.mocked(orgTimesheetService.list).mockResolvedValue({
      month: row.month,
      locked: false,
      items: [row],
    });
    mount(<OrgTimesheetsPage />);
    await screen.findByRole("button", { name: "Xem buổi dạy của Nguyễn Văn A" });
    expect(screen.queryByRole("button", { name: "Duyệt" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Khoá tháng" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sinh lại bảng công" })).toBeNull();
  });

  it("tải lại trạng thái nháp khi API duyệt báo số liệu đổi", async () => {
    vi.mocked(orgTimesheetService.list)
      .mockResolvedValueOnce({ month: row.month, locked: false, items: [row] })
      .mockResolvedValue({ month: row.month, locked: false, items: [{ ...row, status: "draft" }] });
    vi.mocked(orgTimesheetService.approve).mockRejectedValue(
      new ApiError(409, "TIMESHEET_CHANGED", "")
    );
    mount(<OrgTimesheetsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Duyệt" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Duyệt bảng công" }));
    await screen.findByText("Nháp");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("button", { name: "Duyệt" })).toBeNull();
    expect(orgTimesheetService.approve).toHaveBeenCalledWith("org", row.month, "teacher");
  });

  it("cho giảng viên dạy thay xác nhận bản xem trước chưa được sinh", async () => {
    const preview: TimesheetRow = {
      ...row,
      id: undefined,
      status: "draft",
      persisted: false,
      organization_id: "substitute-org",
    };
    vi.mocked(orgTimesheetService.organizations).mockResolvedValue({
      items: [{ id: "substitute-org", name: "Tổ chức dạy thay" }],
    });
    vi.mocked(orgTimesheetService.mine)
      .mockResolvedValueOnce({ month: row.month, locked: false, timesheet: preview, sessions: [] })
      .mockResolvedValue({
        month: row.month,
        locked: false,
        timesheet: { ...row, organization_id: "substitute-org" },
        sessions: [],
      });
    vi.mocked(orgTimesheetService.confirm).mockResolvedValue(row);
    mount(<TeacherTimesheetsPage />);
    await screen.findByText("Bản xem trước");
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận công" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận công" }));
    await screen.findByText("Đã xác nhận");
    expect(orgTimesheetService.confirm).toHaveBeenCalledWith(
      "substitute-org",
      currentTimesheetMonth()
    );
  });
});
