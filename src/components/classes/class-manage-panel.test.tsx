/**
 * B-12: quản lý lớp từ giao diện. Nút chỉ hiện khi backend báo can_manage / can_assign_teachers (cùng hàm kiểm với
 * API ghi), và mỗi thao tác gọi đúng endpoint /classes/:id/*. Test ĐỎ nếu UI tự suy quyền từ vai trò hoặc bỏ nút kích hoạt.
 * Bố cục: nút chính theo trạng thái, 6 tab (mặc định Tổng quan), ghi danh/gán giảng viên mở trong hộp thoại, "Lưu trữ lớp" trong menu ⋯.
 */

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
const { toastSuccess } = vi.hoisted(() => ({ toastSuccess: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: vi.fn() } }));
// Đơn xin vắng có test riêng; ở đây kiểm panel chỉ hỏi khi trang giảng viên truyền absenceRequestsHref.
const { absenceHook } = vi.hoisted(() => ({ absenceHook: vi.fn() }));
vi.mock("@/hooks/queries/use-absence-requests", () => ({ useTeacherAbsenceRequests: absenceHook }));

import { ClassManagePanel } from "./class-manage-panel";
import { NotFoundError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const CLASS_ID = "c1";

function serve(cls: Record<string, unknown>) {
  mockApi.get.mockImplementation((url: string) => {
    if (url === `/classes/${CLASS_ID}`) return Promise.resolve(envelope({ id: CLASS_ID, name: "Lớp A", teacher_count: 1, student_count: 1, ...cls }));
    if (url.endsWith("/teachers") && url.startsWith("/classes/"))
      return Promise.resolve(envelope({ teachers: [{ id: "tc1", teacher_id: "t1", role: "primary", teacher: { user_name: "gv1", full_name: "Cô Lan" } }], total: 1 }));
    if (url.endsWith("/students"))
      return Promise.resolve(envelope({ students: [{ id: "sc1", student_id: "s1", user_name: "hs1", full_name: "Bé Minh", status: "active" }], total: 1, page: 1, page_size: 100 }));
    if (url.endsWith("/enrollable-students")) return Promise.resolve(envelope({ students: [{ id: "s2", user_name: "hs2", full_name: "Bé Hoa" }] }));
    // Ô chọn giảng viên đọc /classes/:id/assignable-teachers (backend lọc theo thành viên tổ chức), không phải /teachers công khai.
    if (url === `/classes/${CLASS_ID}/assignable-teachers`)
      return Promise.resolve(envelope({ teachers: [{ id: "t2", user_name: "gv2", full_name: "Thầy Nam" }] }));
    if (url === `/classes/${CLASS_ID}/schedules`) return Promise.resolve(envelope([]));
    if (url === `/classes/${CLASS_ID}/sessions`) return Promise.resolve(envelope({ data: [], total: 0, page: 1, page_size: 20 }));
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  mockApi.put.mockResolvedValue(envelope({}));
  mockApi.post.mockResolvedValue(envelope({}));
  mockApi.delete.mockResolvedValue(envelope(null));
}

beforeEach(() => {
  resetMockApi();
  toastSuccess.mockClear();
  absenceHook.mockReset();
  absenceHook.mockReturnValue({ data: undefined });
});

const openTab = (name: RegExp | string) => userEvent.click(screen.getByRole("tab", { name }));

describe("ClassManagePanel — nút nhắn tin", () => {
  it("trang lớp của giáo viên (showMessageButton): có nút 'Nhắn tin' ở từng học viên", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" showMessageButton />);
    expect(await screen.findByRole("button", { name: "Nhắn tin cho Bé Minh" })).toBeTruthy();
  });

  it("trang lớp của chủ tổ chức (mặc định): không có nút nhắn tin", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" />);
    expect(await screen.findByText("Bé Minh")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Nhắn tin cho/ })).toBeNull();
  });
});

describe("ClassManagePanel", () => {
  it("người quản lý lớp nháp: thấy 'Kích hoạt lớp' và nhãn tiếng Việt, bấm thì PUT status=active", async () => {
    serve({ status: "draft", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    expect(await screen.findByText("Nháp")).toBeTruthy();
    expect(screen.queryByText("draft")).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: /Kích hoạt lớp/ }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { status: "active" }));
  });

  it("ghi danh học viên chọn từ danh sách trong hộp thoại (không dán id), gán giảng viên cũng trong hộp thoại, gỡ có xác nhận", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    // Ô chọn người không bung sẵn: chỉ có sau khi bấm nút.
    await screen.findByText("Lớp A");
    expect(screen.queryByPlaceholderText("Tìm học viên để ghi danh")).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "Ghi danh học viên" }));
    await userEvent.click(await screen.findByRole("button", { name: "Ghi danh Bé Hoa" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith(`/classes/${CLASS_ID}/students`, { student_id: "s2" }));
    await userEvent.keyboard("{Escape}");

    await openTab(/Giảng viên/);
    expect(screen.queryByPlaceholderText("Tìm giảng viên theo tên")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Gán giảng viên" }));
    await userEvent.click(await screen.findByRole("button", { name: "Gán Thầy Nam" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledWith(`/classes/${CLASS_ID}/teachers`, { teacher_id: "t2", role: "assistant" }));
    await userEvent.keyboard("{Escape}");

    await userEvent.click(await screen.findByRole("button", { name: "Gỡ giảng viên Cô Lan" }));
    expect(mockApi.delete).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Gỡ khỏi lớp" }));
    await waitFor(() => expect(mockApi.delete).toHaveBeenCalledWith(`/classes/${CLASS_ID}/teachers/t1`));
  });

  it("giảng viên được gán (can_manage nhưng không can_assign_teachers): ẩn gán/gỡ giảng viên, vẫn ghi danh được", async () => {
    serve({ status: "active", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="teachers" />);

    await screen.findByText("Cô Lan");
    expect(screen.queryByRole("button", { name: /Gỡ giảng viên/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Gán giảng viên" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ghi danh học viên" }));
    expect(await screen.findByPlaceholderText("Tìm học viên để ghi danh")).toBeTruthy();
  });

  it("người quản lý chỉ được lưu trữ lớp: 'Lưu trữ lớp' nằm trong menu ⋯ (hộp xác nhận, PUT status=archived), không có nút xoá", async () => {
    // Lớp còn học viên chỉ lưu trữ được khi đã qua ngày kết thúc (chốt 05/12/2026).
    serve({ status: "active", can_manage: true, can_assign_teachers: true, is_ended: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    // Không còn nút "Lưu trữ lớp" bày sẵn ở đầu trang: phải mở menu.
    await screen.findByText("Lớp A");
    expect(screen.queryByRole("button", { name: "Lưu trữ lớp" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Lưu trữ lớp" }));
    expect(mockApi.put).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Lưu trữ lớp" }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { status: "archived" }));
    expect(mockApi.delete).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Xoá lớp|Xoá vĩnh viễn/ })).toBeNull();
  });

  it("'Sửa thông tin lớp' nằm trong menu ⋯; lưu chỉ gửi trường đã đổi qua PUT /classes/:id", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    await screen.findByText("Lớp A");
    expect(screen.queryByRole("button", { name: "Sửa thông tin lớp" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Thao tác khác" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Sửa thông tin lớp" }));
    const name = await screen.findByLabelText("Tên lớp *");
    await userEvent.clear(name);
    await userEvent.type(name, "Lớp B");
    await userEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { name: "Lớp B" }));
  });

  it("lớp đã lưu trữ: không còn nút 'Lưu trữ lớp'", async () => {
    serve({ status: "archived", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    expect(await screen.findByText("Đã lưu trữ")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thao tác khác" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu trữ lớp" })).toBeNull();
  });

  it("lớp đã lưu trữ: nhãn + thông báo chỉ đọc, ẩn mọi nút ghi (ghi danh, gán, gỡ), vẫn xem được danh sách", async () => {
    serve({ status: "archived", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" />);

    expect(await screen.findByText("Bé Minh")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ghi danh học viên" })).toBeNull();
    expect(screen.getByText("Đã lưu trữ")).toBeTruthy();
    expect(screen.getByText(/Lớp đã lưu trữ: chỉ xem/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Gỡ học viên/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Gỡ giảng viên/ })).toBeNull();
    expect(screen.queryByPlaceholderText("Tìm học viên để ghi danh")).toBeNull();
    expect(screen.queryByPlaceholderText("Tìm giảng viên theo tên")).toBeNull();
    await openTab(/Giảng viên/);
    expect(screen.getByText("Cô Lan")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Gỡ giảng viên/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Gán giảng viên" })).toBeNull();
    expect(screen.queryByText("Bạn chỉ có quyền xem lớp này.")).toBeNull();
  });

  it("lớp đã lưu trữ + có quyền quản lý: 'Mở lại lớp' gọi PUT status=active", async () => {
    serve({ status: "archived", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    await userEvent.click(await screen.findByRole("button", { name: "Mở lại lớp" }));
    await waitFor(() => expect(mockApi.put).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { status: "active" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Đã mở lại lớp"));
    expect(toastSuccess).not.toHaveBeenCalledWith("Đã kích hoạt lớp");
  });

  it("lớp đã lưu trữ + chỉ xem (không can_manage): không có 'Mở lại lớp'", async () => {
    serve({ status: "archived" });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" />);

    await screen.findByText("Bé Minh");
    expect(screen.queryByRole("button", { name: "Mở lại lớp" })).toBeNull();
  });

  it("chỉ có quyền xem (không có cờ nào): không có nút kích hoạt, ghi danh, gỡ", async () => {
    serve({ status: "draft" });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" />);

    await screen.findByText("Bé Minh");
    expect(screen.queryByRole("button", { name: /Kích hoạt lớp/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thao tác khác" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lưu trữ lớp" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ghi danh học viên" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Gỡ học viên/ })).toBeNull();
    expect(screen.getByText("Bạn chỉ có quyền xem lớp này.")).toBeTruthy();
  });

  it("lớp không xem được (404): hiện 'Không tìm thấy lớp' thay vì trang trắng", async () => {
    mockApi.get.mockRejectedValue(new NotFoundError("class not found"));
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    expect(await screen.findByText("Không tìm thấy lớp")).toBeTruthy();
    expect(screen.queryByText("Không thể tải dữ liệu")).toBeNull();
  });

  it("Q3-04: tab 'Lịch & buổi học' hiện lịch hằng tuần và buổi học; mở thẳng bằng initialTab", async () => {
    serve({ status: "active", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" />);

    await screen.findByText("Bé Minh");
    expect(mockApi.get).not.toHaveBeenCalledWith(`/classes/${CLASS_ID}/schedules`);
    await openTab(/Lịch & buổi học/);
    expect(await screen.findByText("Chưa có lịch học hằng tuần")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Thêm lịch học/ })).toBeTruthy();
    expect(screen.queryByText("Bé Minh")).toBeNull();
  });

  it("Q3-04: initialTab='schedule' mở thẳng tab Lịch & buổi học; lớp lưu trữ thì không có nút thêm", async () => {
    serve({ status: "archived", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="schedule" />);

    expect(await screen.findByText("Chưa có lịch học hằng tuần")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Thêm lịch học/ })).toBeNull();
  });

  it("Q3-15: header lớp có nhãn nguồn 'Cá nhân' / 'Tổ chức'", async () => {
    serve({ status: "active" });
    const { unmount } = renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    expect(await screen.findByText("Cá nhân")).toBeTruthy();
    unmount();

    serve({ status: "active", organization_id: "org-1" });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    expect(await screen.findByText("Tổ chức")).toBeTruthy();
    expect(screen.queryByText("Cá nhân")).toBeNull();
  });

  it("Q4-T16: lớp gắn khoá, ô chọn học viên rỗng: nói rõ chỉ thêm được học viên đã ghi danh khoá", async () => {
    serve({ status: "active", can_manage: true, course_id: "course-1" });
    const base = mockApi.get.getMockImplementation()!;
    mockApi.get.mockImplementation((url: string) =>
      url.endsWith("/enrollable-students") ? Promise.resolve(envelope({ students: [] })) : base(url),
    );
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Ghi danh học viên" }));
    expect(await screen.findByText(/Chỉ thêm được học viên đã ghi danh khoá học của lớp này/)).toBeTruthy();
  });
});

const vnDay = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

function serveSessions(cls: Record<string, unknown>, sessions: Record<string, unknown>[]) {
  serve(cls);
  const base = mockApi.get.getMockImplementation()!;
  mockApi.get.mockImplementation((url: string) =>
    url === `/classes/${CLASS_ID}/sessions`
      ? Promise.resolve(envelope({ data: sessions, total: sessions.length, page: 1, page_size: 50 }))
      : base(url),
  );
}

const session = (id: string, offset: number, extra: Record<string, unknown> = {}) => ({
  id,
  class_id: CLASS_ID,
  date: vnDay(offset),
  start_time: offset === 0 ? "23:00" : "09:00",
  end_time: offset === 0 ? "23:59" : "10:00",
  status: "scheduled",
  topic: `Chủ đề ${id}`,
  ...extra,
});

// Buổi "hôm nay" kéo dài tới 23:59 giờ VN: ghim đồng hồ ở 10:00 giờ VN để test không đổi kết quả khi chạy sát nửa đêm.
// Chỉ giả `Date` (không giả setTimeout) nên waitFor/userEvent vẫn chạy bình thường.
const pinClock = () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T03:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());
};

describe("ClassManagePanel: bố cục tab + header", () => {
  pinClock();

  it("mở mặc định ở tab Tổng quan (không dựng danh sách học viên), tab có số đếm", async () => {
    serve({ status: "active", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    expect(await screen.findByText("Buổi học sắp tới")).toBeTruthy();
    expect(screen.getByText("Cần làm")).toBeTruthy();
    expect(screen.queryByText("Bé Minh")).toBeNull();
    expect(screen.getByRole("tab", { name: "Học viên (1)" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Giảng viên (1)" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Lịch & buổi học/ })).toBeTruthy();
  });

  it("Tổng quan: tối đa 3 buổi tới, buổi hôm nay có 'Điểm danh', việc cần làm đếm buổi đã qua chưa điểm danh + đơn vắng chờ duyệt", async () => {
    serveSessions({ status: "active", can_manage: true }, [
      session("qua", -1, { student_count: 1, attendance_complete: false }),
      session("nay", 0),
      session("t2", 2),
      session("t4", 4),
      session("t6", 6),
    ]);
    absenceHook.mockReturnValue({ data: { total: 2 } });
    renderWithProviders(
      <ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" absenceRequestsHref="/teacher/absence-requests" />,
    );

    expect(await screen.findByText("Chủ đề nay")).toBeTruthy();
    expect(screen.getByText("Chủ đề t2")).toBeTruthy();
    expect(screen.getByText("Chủ đề t4")).toBeTruthy();
    expect(screen.queryByText("Chủ đề t6")).toBeNull();
    expect(screen.queryByText("Chủ đề qua")).toBeNull();
    expect(screen.getByText("Hôm nay")).toBeTruthy();
    expect(screen.getByText("Đơn xin vắng chờ duyệt")).toBeTruthy();
    expect(screen.getByText("Buổi đã qua chưa điểm danh đủ")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem" }).getAttribute("href")).toBe("/teacher/absence-requests");
    // Hỏi đơn vắng đúng lớp, chỉ đơn đang chờ.
    expect(absenceHook).toHaveBeenCalledWith({ class_id: CLASS_ID, status: "pending", page_size: 1 }, { enabled: true });
  });

  it("Tổng quan: lớp chưa có buổi nào -> 'Lớp chưa có lịch học' + 'Tạo lịch học' mở tab Lịch & buổi học", async () => {
    serve({ status: "active", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    await userEvent.click(await screen.findByRole("button", { name: "Tạo lịch học" }));
    expect(await screen.findByText("Chưa có lịch học hằng tuần")).toBeTruthy();
  });

  it("nút chính theo trạng thái: đang hoạt động -> Điểm danh (trỏ tới attendanceHref), 'buổi hôm nay' khi có buổi hôm nay", async () => {
    serveSessions({ status: "active", can_manage: true }, [session("nay", 0)]);
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);

    const link = await screen.findByRole("link", { name: "Điểm danh buổi hôm nay" });
    expect(link.getAttribute("href")).toBe("/teacher/classes/c1/attendance");
    expect(screen.queryByRole("button", { name: /Kích hoạt lớp|Mở lại lớp/ })).toBeNull();
  });

  it("nút chính theo trạng thái: nháp -> Kích hoạt lớp, lưu trữ -> Mở lại lớp; cả hai chỉ có link phụ 'Xem điểm danh'", async () => {
    serveSessions({ status: "draft", can_manage: true }, [session("t2", 2)]);
    const first = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("button", { name: /Kích hoạt lớp/ })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^Điểm danh/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Xem điểm danh" }).getAttribute("href")).toBe("/teacher/classes/c1/attendance");
    first.unmount();

    serveSessions({ status: "archived", can_manage: true }, [session("t2", 2)]);
    const second = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("button", { name: "Mở lại lớp" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^Điểm danh/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Xem điểm danh" }).getAttribute("href")).toBe("/teacher/classes/c1/attendance");
    second.unmount();

    // Giảng viên chỉ được xem lớp lưu trữ (không can_manage) vẫn vào được điểm danh chỉ xem.
    serveSessions({ status: "archived" }, [session("t2", 2)]);
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("link", { name: "Xem điểm danh" })).toBeTruthy();
  });

  it("lớp đang hoạt động: 'Điểm danh' là nút chính, không có 'Xem điểm danh'; khu tổ chức (không attendanceHref) không có cả hai", async () => {
    serveSessions({ status: "active", can_manage: true }, [session("t2", 2)]);
    const first = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("link", { name: "Điểm danh" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Xem điểm danh" })).toBeNull();
    first.unmount();

    serve({ status: "archived", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    await screen.findByRole("button", { name: "Mở lại lớp" });
    expect(screen.queryByRole("link", { name: /điểm danh/i })).toBeNull();
  });

  it("M4: lớp đã qua ngày kết thúc ẩn 'Ghi danh học viên' (header, tab Học viên, hộp thoại) nhưng vẫn lưu trữ được", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true, is_ended: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} initialTab="students" />);

    expect(await screen.findByText("Bé Minh")).toBeTruthy();
    expect(screen.getByText("Đã kết thúc")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ghi danh học viên" })).toBeNull();
    expect(screen.queryByPlaceholderText("Tìm học viên để ghi danh")).toBeNull();
    // Chốt 05/12/2026: không có nút gỡ học viên ở bất kỳ vai nào.
    expect(screen.queryByRole("button", { name: /Gỡ học viên/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Thao tác khác" })).toBeTruthy();
  });

  it("người chỉ xem và không có link điểm danh: không dựng khối nút rỗng ở đầu trang", async () => {
    serve({ status: "active" });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    await screen.findByText("Lớp A");
    expect(screen.queryByTestId("page-header-actions")).toBeNull();
  });

  it("hộp xác nhận lưu trữ: đóng bằng Huỷ thì focus quay về nút ⋯", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true, is_ended: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    const more = await screen.findByRole("button", { name: "Thao tác khác" });
    await userEvent.click(more);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Lưu trữ lớp" }));
    await userEvent.click(await screen.findByRole("button", { name: "Huỷ" }));
    await waitFor(() => expect(document.activeElement).toBe(more));
  });

  it("lớp còn học viên chưa kết thúc: 'Lưu trữ lớp' bị khoá kèm lý do, không mở hộp xác nhận (chốt 05/12/2026)", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    await userEvent.click(await screen.findByRole("button", { name: "Thao tác khác" }));
    const item = await screen.findByRole("menuitem", { name: /Lưu trữ lớp/ });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(item.textContent).toContain("lưu trữ được sau ngày kết thúc");
    await userEvent.click(item);
    expect(screen.queryByRole("button", { name: "Huỷ" })).toBeNull();
    expect(mockApi.put).not.toHaveBeenCalled();
  });

  it("hộp chọn người để ghi danh có mô tả", async () => {
    serve({ status: "active", can_manage: true, can_assign_teachers: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    await screen.findByText("Lớp A");
    await userEvent.click(screen.getByRole("button", { name: "Ghi danh học viên" }));
    expect(await screen.findByText(/bấm Ghi danh để thêm học viên vào lớp/)).toBeTruthy();
  });

  it("lớp lưu trữ: việc 'buổi đã qua chưa điểm danh' dẫn tới 'Xem điểm danh' (chỉ đọc); lớp đang hoạt động vẫn là 'Điểm danh'", async () => {
    const unmarked = session("qua", -1, { student_count: 1, attendance_complete: false });
    serveSessions({ status: "archived", can_manage: true }, [unmarked]);
    const first = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    await screen.findByText("Buổi đã qua chưa điểm danh đủ");
    expect(screen.queryByRole("link", { name: /^Điểm danh/ })).toBeNull();
    // Link ở đầu trang và link trong "Cần làm" đều là "Xem điểm danh".
    expect(screen.getAllByRole("link", { name: "Xem điểm danh" })).toHaveLength(2);
    first.unmount();

    serveSessions({ status: "active", can_manage: true }, [unmarked]);
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    await screen.findByText("Buổi đã qua chưa điểm danh đủ");
    expect(screen.getAllByRole("link", { name: "Điểm danh" })).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Xem điểm danh" })).toBeNull();
  });

  it("lớp chưa có buổi nào (kể cả đã kết thúc): không có nút/link điểm danh; có buổi thì có", async () => {
    serve({ status: "active", can_manage: true, is_ended: true });
    const first = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("button", { name: "Tạo lịch học" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /điểm danh/i })).toBeNull();
    first.unmount();

    serve({ status: "archived", can_manage: true });
    const second = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("button", { name: "Mở lại lớp" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /điểm danh/i })).toBeNull();
    second.unmount();

    serveSessions({ status: "active", can_manage: true, is_ended: true }, [session("qua", -1)]);
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("link", { name: "Điểm danh" })).toBeTruthy();
  });

  it("đang tải danh sách buổi: chưa có nút điểm danh (không hiện rồi biến mất); tải xong có buổi thì hiện; tải lỗi thì vẫn hiện", async () => {
    serve({ status: "active", can_manage: true });
    const base = mockApi.get.getMockImplementation()!;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    mockApi.get.mockImplementation((url: string) =>
      url === `/classes/${CLASS_ID}/sessions`
        ? gate.then(() => envelope({ data: [session("t2", 2)], total: 1, page: 1, page_size: 50 }))
        : base(url),
    );
    const first = renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);

    // Lớp đã tải nhưng buổi học còn đang tải: các nút khác đã có, riêng điểm danh chưa.
    await screen.findByRole("button", { name: "Ghi danh học viên" });
    expect(screen.queryByRole("link", { name: /điểm danh/i })).toBeNull();
    release();
    expect(await screen.findByRole("link", { name: "Điểm danh" })).toBeTruthy();
    first.unmount();

    // Không tải được danh sách buổi: không chứng minh được lớp trống nên vẫn đưa lối vào điểm danh.
    serve({ status: "active", can_manage: true });
    const ok = mockApi.get.getMockImplementation()!;
    mockApi.get.mockImplementation((url: string) =>
      url === `/classes/${CLASS_ID}/sessions` ? Promise.reject(new Error("boom")) : ok(url),
    );
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} attendanceHref="/teacher/classes/c1/attendance" />);
    expect(await screen.findByRole("link", { name: "Điểm danh" })).toBeTruthy();
  });

  it("headingLevel: mặc định tên lớp là h1; khu tổ chức truyền h2 để trang chỉ có một h1", async () => {
    serve({ status: "active", can_manage: true });
    const first = renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);
    expect(await screen.findByRole("heading", { level: 1, name: /Lớp A/ })).toBeTruthy();
    first.unmount();

    serve({ status: "active", can_manage: true });
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} headingLevel="h2" />);
    expect(await screen.findByRole("heading", { level: 2, name: /Lớp A/ })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("tab điều khiển từ ngoài: `tab` quyết định tab đang mở, đổi tab gọi onTabChange", async () => {
    serve({ status: "active", can_manage: true });
    const onTabChange = vi.fn();
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} tab="schedule" onTabChange={onTabChange} />);

    expect(await screen.findByText("Chưa có lịch học hằng tuần")).toBeTruthy();
    await openTab("Học viên (1)");
    expect(onTabChange).toHaveBeenCalledWith("students");
  });

  it("Bài tập và Bản ghi chỉ có tab khi trang truyền nội dung; nội dung nằm trong tab, không dưới trang", async () => {
    serve({ status: "active", can_manage: true });
    renderWithProviders(
      <ClassManagePanel classId={CLASS_ID} assignmentsTab={<p>nội dung bài tập</p>} recordingsTab={<p>nội dung bản ghi</p>} />,
    );

    await screen.findByText("Buổi học sắp tới");
    expect(screen.queryByText("nội dung bài tập")).toBeNull();
    expect(screen.queryByText("nội dung bản ghi")).toBeNull();
    await openTab(/Bài tập/);
    expect(screen.getByText("nội dung bài tập")).toBeTruthy();
    expect(screen.queryByText("nội dung bản ghi")).toBeNull();
    await openTab("Bản ghi");
    expect(screen.getByText("nội dung bản ghi")).toBeTruthy();
  });

  it("lớp 404 không có nút Điểm danh dù trang truyền attendanceHref", async () => {
    mockApi.get.mockRejectedValue(new NotFoundError("class not found"));
    renderWithProviders(
      <ClassManagePanel
        classId={CLASS_ID}
        attendanceHref="/teacher/classes/c1/attendance"
        assignmentsTab={<p>nội dung bài tập</p>}
        recordingsTab={<p>nội dung bản ghi</p>}
      />,
    );
    expect(await screen.findByText("Không tìm thấy lớp")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Điểm danh/i })).toBeNull();
    // Lớp 404: không có tab nào, không có danh sách bài tập hay bản ghi của lớp lạ.
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("tab", { name: /Bài tập/ })).toBeNull();
    expect(screen.queryByText("nội dung bài tập")).toBeNull();
    expect(screen.queryByText("nội dung bản ghi")).toBeNull();
  });
});

describe("ClassManagePanel: khu tổ chức (/org/classes/[id], không truyền prop của giảng viên)", () => {
  pinClock();

  it("không có Nhắn tin, không có Điểm danh, không có tab Bài tập/Bản ghi, không hỏi đơn xin vắng; vẫn quản lý học viên/giảng viên", async () => {
    serveSessions({ status: "active", can_manage: true, can_assign_teachers: true }, [session("nay", 0)]);
    renderWithProviders(<ClassManagePanel classId={CLASS_ID} />);

    expect(await screen.findByText("Chủ đề nay")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Điểm danh/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Bài tập/ })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Bản ghi" })).toBeNull();
    expect(absenceHook).toHaveBeenCalledWith(expect.anything(), { enabled: false });
    expect(mockApi.get.mock.calls.some(([url]) => String(url).includes("/assignments"))).toBe(false);

    await openTab("Học viên (1)");
    expect(await screen.findByText("Bé Minh")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Nhắn tin cho/ })).toBeNull();
    // Chốt 05/12/2026: không có nút gỡ học viên ở bất kỳ vai nào.
    expect(screen.queryByRole("button", { name: /Gỡ học viên/ })).toBeNull();
    await openTab("Giảng viên (1)");
    expect(screen.getByRole("button", { name: "Gán giảng viên" })).toBeTruthy();
  });
});
