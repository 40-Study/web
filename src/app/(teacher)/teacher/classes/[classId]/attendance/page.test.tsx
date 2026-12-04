/**
 * QA B-18: lớp không tồn tại / của giảng viên khác (API 404) trước đây hiện trang điểm danh rỗng như lớp chưa có
 * buổi. Phải báo rõ; lỗi khác (mạng, 500) KHÔNG bị nhầm thành "không tìm thấy".
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, ForbiddenError } from "@/lib/errors";

const state = vi.hoisted(() => ({ sessions: {} as Record<string, unknown>, classStatus: undefined as string | undefined, className: undefined as string | undefined, hasChanges: false, rows: [] as unknown[], attendances: { data: [], isLoading: false } as Record<string, unknown>, refetchSessions: vi.fn(), refetchAttendances: vi.fn() }));

vi.mock("next/navigation", () => ({ useParams: () => ({ classId: "class-1" }) }));
vi.mock("@/hooks/queries/use-classes", () => ({ useClassStudentsByClassId: () => ({ data: [], isLoading: false }) }));
vi.mock("@/hooks/queries/use-class-manage", () => ({
  useClassById: () => ({ data: state.classStatus ? { id: "class-1", status: state.classStatus, name: state.className } : undefined }),
}));
vi.mock("@/hooks/queries/use-sessions", () => ({
  useAllClassSessions: () => ({ ...state.sessions, refetch: state.refetchSessions }),
  useSessionAttendances: () => ({ ...state.attendances, refetch: state.refetchAttendances }),
  useBulkMarkAttendance: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateAttendance: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/components/attendance/use-attendance-draft", () => ({
  useAttendanceDraft: () => ({
    rows: state.rows,
    setStatus: vi.fn(),
    setNote: vi.fn(),
    markAllPresent: vi.fn(),
    reset: vi.fn(),
    changes: { toCreate: [], toUpdate: [] },
    hasChanges: state.hasChanges,
  }),
}));
vi.mock("@/components/attendance/attendance-table", () => ({ AttendanceTable: ({ disabled }: { disabled?: boolean }) => <div data-testid="table" data-disabled={String(!!disabled)}>BANG DIEM DANH</div> }));

import ClassAttendancePage from "./page";

beforeEach(() => {
  state.sessions = {};
  state.classStatus = "active";
  state.className = undefined;
  state.hasChanges = false;
  state.rows = [];
  state.attendances = { data: [], isLoading: false };
  state.refetchSessions = vi.fn();
  state.refetchAttendances = vi.fn();
});

describe("ClassAttendancePage — lớp không xem được", () => {
  it("API 404: hiện 'Không tìm thấy lớp học', không hiện trang điểm danh rỗng", () => {
    state.sessions = { data: undefined, isLoading: false, isError: true, error: new ApiError(404, "ERR_NOT_FOUND", "class not found") };
    render(<ClassAttendancePage />);

    expect(screen.getByRole("heading", { name: "Không tìm thấy lớp học" })).toBeTruthy();
    expect(screen.queryByText(/chưa có buổi học nào/)).toBeNull();
  });

  it("API 403: hiện 'Không có quyền truy cập'", () => {
    state.sessions = { data: undefined, isLoading: false, isError: true, error: new ApiError(403, "ERR_FORBIDDEN", "forbidden") };
    render(<ClassAttendancePage />);

    expect(screen.getByRole("heading", { name: "Không có quyền truy cập" })).toBeTruthy();
  });

  it("lỗi khác (500): không nhầm thành 'không tìm thấy lớp'", () => {
    state.sessions = { data: undefined, isLoading: false, isError: true, error: new ApiError(500, "ERR", "boom") };
    render(<ClassAttendancePage />);

    expect(screen.queryByRole("heading", { name: "Không tìm thấy lớp học" })).toBeNull();
  });
});
describe("ClassAttendancePage — tiêu đề", () => {
  const withSessions = () => {
    state.sessions = { data: { sessions: [], total: 0 }, isLoading: false };
  };

  it("có tên lớp: tiêu đề là 'Điểm danh · <tên lớp>'", () => {
    withSessions();
    state.className = "Lớp ReactJS K12";
    render(<ClassAttendancePage />);
    expect(screen.getByRole("heading", { level: 1, name: "Điểm danh · Lớp ReactJS K12" })).toBeTruthy();
  });

  it("chưa có tên lớp (đang tải): tiêu đề vẫn là 'Điểm danh', không có '· undefined'", () => {
    withSessions();
    render(<ClassAttendancePage />);
    expect(screen.getByRole("heading", { level: 1, name: "Điểm danh" })).toBeTruthy();
  });
});

describe("ClassAttendancePage — lớp đã lưu trữ (chỉ đọc)", () => {
  const withSession = () => {
    state.sessions = {
      data: { sessions: [{ id: "s1", date: "2026-10-01", start_time: "19:00", end_time: "20:30", status: "completed" }] },
      isLoading: false,
    };
  };

  it("lớp lưu trữ: thông báo chỉ đọc, khoá 'Đánh dấu tất cả có mặt' và 'Lưu điểm danh', bảng ở chế độ khoá", () => {
    state.classStatus = "archived";
    withSession();
    render(<ClassAttendancePage />);

    expect(screen.getByText(/Lớp đã lưu trữ: chỉ xem điểm danh/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Đánh dấu tất cả có mặt" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Lưu điểm danh" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("table").getAttribute("data-disabled")).toBe("true");
  });

  it("lớp lưu trữ: nút Lưu vẫn khoá dù có thay đổi và không rảnh tay, nút 'Đánh dấu tất cả' khoá dù có học viên", () => {
    state.classStatus = "archived";
    state.hasChanges = true;
    state.rows = [{ studentId: "u1" }];
    withSession();
    render(<ClassAttendancePage />);

    expect((screen.getByRole("button", { name: "Lưu điểm danh" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Đánh dấu tất cả có mặt" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("lớp đang hoạt động có thay đổi và có học viên: hai nút đó bật", () => {
    state.hasChanges = true;
    state.rows = [{ studentId: "u1" }];
    withSession();
    render(<ClassAttendancePage />);

    expect((screen.getByRole("button", { name: "Lưu điểm danh" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Đánh dấu tất cả có mặt" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("lớp đang hoạt động: không có thông báo lưu trữ, bảng không bị khoá", () => {
    withSession();
    render(<ClassAttendancePage />);

    expect(screen.queryByText(/Lớp đã lưu trữ/)).toBeNull();
    expect(screen.getByTestId("table").getAttribute("data-disabled")).toBe("false");
  });
});

describe("ClassAttendancePage — Q3-21 / Q3-04", () => {
  it("lớp chưa có buổi học: thông báo kèm liên kết tới tab 'Lịch học' của lớp", () => {
    state.sessions = { data: { sessions: [] }, isLoading: false };
    render(<ClassAttendancePage />);

    expect(screen.getByText(/chưa có buổi học nào/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Tạo lịch học cho lớp" }).getAttribute("href")).toBe("/teacher/classes/class-1?tab=schedule");
  });

  it("có học viên: render cả bố cục thẻ (mobile, md:hidden) lẫn bảng (hidden md:block)", () => {
    state.rows = [{ studentId: "u1", name: "Bé Minh" }];
    state.sessions = {
      data: { sessions: [{ id: "s1", date: "2026-10-01", start_time: "19:00", end_time: "20:30", status: "completed" }] },
      isLoading: false,
    };
    const { container } = render(<ClassAttendancePage />);

    expect(container.querySelector("ul.space-y-3")?.parentElement?.className).toContain("md:hidden");
    expect(screen.getByTestId("table").parentElement?.className).toContain("hidden md:block");
    expect(screen.getByRole("group", { name: "Trạng thái của Bé Minh" })).toBeTruthy();
  });
});

describe("ClassAttendancePage — buổi chưa diễn ra (Q4-T07)", () => {
  it("chọn buổi sau hôm nay: báo chưa điểm danh được, khoá nút và bảng", () => {
    state.hasChanges = true;
    state.rows = [{ studentId: "u1" }];
    state.sessions = {
      data: { sessions: [{ id: "s-future", date: "2099-01-05", start_time: "18:00", end_time: "20:00", status: "scheduled" }] },
      isLoading: false,
    };
    render(<ClassAttendancePage />);

    expect(screen.getByRole("status").textContent).toContain("Chưa tới giờ bắt đầu buổi học");
    expect((screen.getByRole("button", { name: "Lưu điểm danh" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Đánh dấu tất cả có mặt" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("table").getAttribute("data-disabled")).toBe("true");
  });
});

describe("ClassAttendancePage — quyền ghi theo viewer của buổi", () => {
  const pastSession = (viewer?: Record<string, unknown>) => ({
    id: "s1", date: "2026-10-01", start_time: "19:00", end_time: "20:30", status: "completed", ...(viewer ? { viewer } : {}),
  });
  const setup = (session: Record<string, unknown>) => {
    state.hasChanges = true;
    state.rows = [{ studentId: "u1" }];
    state.sessions = { data: { sessions: [session] }, isLoading: false };
    render(<ClassAttendancePage />);
  };
  const saveDisabled = () => (screen.getByRole("button", { name: "Lưu điểm danh" }) as HTMLButtonElement).disabled;

  it("can_mark_attendance=false: hiện câu chỉ xem, khoá nút và bảng", () => {
    setup(pastSession({ teacher_role: "assistant", can_read_attendance: true, can_mark_attendance: false }));

    expect(screen.getByRole("status").textContent).toContain("Bạn chỉ có quyền xem điểm danh buổi này");
    expect(saveDisabled()).toBe(true);
    expect((screen.getByRole("button", { name: "Đánh dấu tất cả có mặt" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("table").getAttribute("data-disabled")).toBe("true");
  });

  it("can_mark_attendance=true: ghi được, không có ghi chú nào", () => {
    setup(pastSession({ teacher_role: "primary", can_read_attendance: true, can_mark_attendance: true }));

    expect(screen.queryByRole("status")).toBeNull();
    expect(saveDisabled()).toBe(false);
    expect(screen.getByTestId("table").getAttribute("data-disabled")).toBe("false");
  });

  it("không có viewer (backend cũ): giữ cách cũ, ghi được", () => {
    setup(pastSession());

    expect(screen.queryByRole("status")).toBeNull();
    expect(saveDisabled()).toBe(false);
  });

  it("buổi hôm nay nhưng chưa tới giờ bắt đầu: khoá ghi dù viewer cho phép", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-24T05:00:00Z")); // 12:00 giờ VN
      setup({
        id: "s-late", date: "2026-11-24", start_time: "18:00", end_time: "19:00", status: "scheduled",
        viewer: { can_read_attendance: true, can_mark_attendance: true },
      });
      expect(screen.getByRole("status").textContent).toContain("Chưa tới giờ bắt đầu buổi học");
      expect(screen.getByRole("status").textContent).toContain("bắt đầu lúc 18:00");
      expect(saveDisabled()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("chỉ xem VÀ chưa tới giờ: chỉ nêu lý do chỉ xem", () => {
    setup({
      id: "s-future", date: "2099-01-05", start_time: "18:00", end_time: "20:00", status: "scheduled",
      viewer: { can_read_attendance: true, can_mark_attendance: false },
    });

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain("chỉ có quyền xem");
  });

  it("lớp đã lưu trữ: chỉ hiện câu lưu trữ, không chồng câu chỉ xem", () => {
    state.classStatus = "archived";
    setup(pastSession({ can_read_attendance: true, can_mark_attendance: false }));

    expect(screen.queryByText(/Bạn chỉ có quyền xem điểm danh buổi này/)).toBeNull();
    expect(screen.getByText(/Lớp đã lưu trữ: chỉ xem điểm danh/)).toBeTruthy();
    expect(saveDisabled()).toBe(true);
  });

  it("buổi đã điểm danh đủ (attendance_complete) được đánh dấu trong danh sách chọn buổi", async () => {
    setup({ ...pastSession(), attendance_complete: true, student_count: 2, attendance_count: 2 });

    // Radix chỉ dựng các mục khi mở ô chọn buổi.
    fireEvent.click(screen.getByRole("combobox"));
    expect(await screen.findByRole("option", { name: /Đã điểm danh đủ/ })).toBeTruthy();
  });
});

describe("ClassAttendancePage — buổi đã huỷ", () => {
  it("buổi huỷ chưa tới giờ: nêu 'đã bị huỷ', không nói 'Chưa tới giờ bắt đầu', khoá ghi", () => {
    state.hasChanges = true;
    state.rows = [{ studentId: "u1" }];
    state.sessions = {
      data: {
        sessions: [{
          id: "s-cancel", date: "2099-01-05", start_time: "18:00", end_time: "20:00", status: "cancelled", cancel_reason: "Giảng viên bận",
          viewer: { can_read_attendance: true, can_mark_attendance: true },
        }],
      },
      isLoading: false,
    };
    render(<ClassAttendancePage />);

    expect(screen.getByText(/Buổi học này đã bị huỷ: Giảng viên bận/)).toBeTruthy();
    expect(screen.queryByText(/Chưa tới giờ bắt đầu buổi học/)).toBeNull();
    expect((screen.getByRole("button", { name: "Lưu điểm danh" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("table").getAttribute("data-disabled")).toBe("true");
  });
});

describe("ClassAttendancePage — lỗi tải điểm danh", () => {
  const withSession = () => {
    state.sessions = {
      data: { sessions: [{ id: "s1", date: "2026-10-01", start_time: "19:00", end_time: "20:30", status: "completed" }] },
      isLoading: false,
    };
  };

  it("403 ATTENDANCE_READ_FORBIDDEN: hiện câu tiếng Việt, KHÔNG có nút Thử lại", () => {
    withSession();
    state.attendances = {
      data: undefined, isLoading: false, isError: true,
      error: new ForbiddenError("forbidden: not your class", "ATTENDANCE_READ_FORBIDDEN"),
    };
    render(<ClassAttendancePage />);

    expect(screen.getByRole("alert").textContent).toContain("Bạn không có quyền xem điểm danh của buổi học này.");
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
  });

  it("403 FORBIDDEN chung: câu quyền chung bằng tiếng Việt, không Thử lại", () => {
    withSession();
    state.attendances = { data: undefined, isLoading: false, isError: true, error: new ForbiddenError("Insufficient permissions") };
    render(<ClassAttendancePage />);

    expect(screen.getByRole("alert").textContent).toContain("Bạn không có quyền thực hiện thao tác này");
    expect(screen.queryByRole("button", { name: /Thử lại/ })).toBeNull();
  });

  it("5xx: vẫn có nút Thử lại", () => {
    withSession();
    state.attendances = { data: undefined, isLoading: false, isError: true, error: new ApiError(500, "ERR", "boom") };
    render(<ClassAttendancePage />);

    expect(screen.getByRole("button", { name: /Thử lại/ })).toBeTruthy();
  });
});

describe("ClassAttendancePage — tới giờ bắt đầu khi trang đang mở", () => {
  it("làm mới danh sách buổi và điểm danh đúng một lần khi tới giờ bắt đầu", () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    try {
      vi.setSystemTime(new Date("2026-11-24T05:00:00Z")); // 12:00 giờ VN
      state.sessions = {
        data: { sessions: [{ id: "s-soon", date: "2026-11-24", start_time: "12:30", end_time: "14:00", status: "scheduled" }] },
        isLoading: false,
      };
      render(<ClassAttendancePage />);
      expect(state.refetchSessions).not.toHaveBeenCalled();

      vi.advanceTimersByTime(29 * 60_000); // 12:29
      expect(state.refetchSessions).not.toHaveBeenCalled();

      vi.advanceTimersByTime(2 * 60_000); // 12:31, qua mốc 12:30 kèm 1s chờ
      expect(state.refetchSessions).toHaveBeenCalledTimes(1);
      expect(state.refetchAttendances).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(60 * 60_000); // không còn mốc nào: không gọi thêm
      expect(state.refetchSessions).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("ClassAttendancePage — đổi buổi khi có bản nháp (Q8-T07)", () => {
  const twoSessions = () => {
    state.sessions = {
      data: {
        sessions: [
          { id: "s1", date: "2026-10-01", start_time: "19:00", end_time: "20:30", status: "completed" },
          { id: "s2", date: "2026-10-03", start_time: "19:00", end_time: "20:30", status: "completed" },
        ],
      },
      isLoading: false,
    };
  };
  // hidden: true vì khi hộp xác nhận (modal) mở, Radix đặt aria-hidden lên phần còn lại của trang, gồm cả ô chọn buổi.
  const select = () => screen.getByRole("combobox", { hidden: true });
  // Ô chọn buổi hiện nhãn của buổi đang chọn (ngày · giờ).
  const S1 = "01/10/2026 · 19:00–20:30";
  const S2 = "03/10/2026 · 19:00–20:30";
  const pickSession = async (label: string) => {
    fireEvent.click(select());
    fireEvent.click(await screen.findByRole("option", { name: label }));
  };

  it("có thay đổi chưa lưu: đổi buổi hỏi xác nhận, chưa đổi ngay; 'Ở lại' giữ nguyên buổi", async () => {
    state.hasChanges = true;
    twoSessions();
    render(<ClassAttendancePage />);
    expect(select().textContent).toContain(S2);

    await pickSession(S1);
    expect(screen.getByText("Bỏ điểm danh chưa lưu?")).toBeTruthy();
    expect(select().textContent).toContain(S2);

    fireEvent.click(screen.getByRole("button", { name: "Ở lại buổi này" }));
    expect(screen.queryByText("Bỏ điểm danh chưa lưu?")).toBeNull();
    expect(select().textContent).toContain(S2);
  });

  it("xác nhận 'Bỏ và chuyển buổi' thì mới đổi sang buổi đã chọn", async () => {
    state.hasChanges = true;
    twoSessions();
    render(<ClassAttendancePage />);
    await pickSession(S1);
    fireEvent.click(await screen.findByRole("button", { name: "Bỏ và chuyển buổi", hidden: true }));
    await waitFor(() => expect(select().textContent).toContain(S1));
  });

  it("không có thay đổi: đổi buổi ngay, không hỏi", async () => {
    state.hasChanges = false;
    twoSessions();
    render(<ClassAttendancePage />);
    await pickSession(S1);
    expect(screen.queryByText("Bỏ điểm danh chưa lưu?")).toBeNull();
    expect(select().textContent).toContain(S1);
  });
});
