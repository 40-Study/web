/**
 * Q3-04: lớp có API lịch học/buổi học nhưng giáo viên không có giao diện nào để tạo. Test ĐỎ nếu tab bị bỏ,
 * nếu form gửi sai tên field/số thứ (0 = Chủ nhật), nếu cho gửi giờ kết thúc <= giờ bắt đầu, hoặc nếu 409 trùng
 * giờ không được nói rõ bằng tiếng Việt.
 */

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
const { toastSuccess, toastError } = vi.hoisted(() => ({ toastSuccess: vi.fn(), toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError } }));

import { ClassScheduleSection } from "./class-schedule-section";
import { ApiError } from "@/lib/errors";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";

const CLASS_ID = "c1";

function serve({ schedules = [] as unknown[], sessions = [] as unknown[] } = {}) {
  mockApi.get.mockImplementation((url: string) => {
    if (url === `/classes/${CLASS_ID}/schedules`) return Promise.resolve(envelope(schedules));
    if (url === `/classes/${CLASS_ID}/sessions`)
      return Promise.resolve(envelope({ data: sessions, total: sessions.length, page: 1, page_size: 20 }));
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  mockApi.post.mockResolvedValue(envelope([]));
  mockApi.put.mockResolvedValue(envelope({}));
  mockApi.delete.mockResolvedValue(envelope(null));
}

const SCHEDULE = {
  id: "sch1",
  class_id: CLASS_ID,
  day_of_week: 1,
  start_time: "18:00",
  end_time: "20:00",
  room: "Phòng 301",
  is_active: true,
  effective_from: "2026-11-02T00:00:00Z",
};

beforeEach(() => {
  resetMockApi();
  toastSuccess.mockClear();
  toastError.mockClear();
});

/** Ô "Thứ trong tuần" là Select (Radix): mở ô rồi chọn mục theo tên. */
async function pickWeekday(label: string) {
  await userEvent.click(screen.getByRole("combobox", { name: "Thứ trong tuần" }));
  await userEvent.click(await screen.findByRole("option", { name: label }));
}

describe("ClassScheduleSection", () => {
  it("liệt kê lịch hằng tuần (nhãn thứ tiếng Việt, giờ, phòng) và các buổi học đã có", async () => {
    serve({
      schedules: [SCHEDULE],
      // Buổi ở tương lai xa: buổi đã qua giờ hiện "Đã diễn ra" (Q6-T04), nên ngày cố định trong quá khứ làm test này trôi theo đồng hồ.
      sessions: [{ id: "s1", class_id: CLASS_ID, date: "2099-01-05", start_time: "18:00", end_time: "20:00", status: "scheduled", topic: "Giới thiệu" }],
    });
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);

    expect(await screen.findByText(/Thứ hai · 18:00–20:00 · Phòng 301/)).toBeTruthy();
    expect(screen.getByText(/Áp dụng từ/)).toBeTruthy();
    expect(await screen.findByText("Giới thiệu")).toBeTruthy();
    expect(screen.getByText("Đã lên lịch")).toBeTruthy();
  });

  it("không có quyền ghi (hoặc lớp lưu trữ): chỉ xem, không có nút thêm/sinh/sửa/xoá", async () => {
    serve({ schedules: [SCHEDULE] });
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite={false} />);

    await screen.findByText(/Thứ hai/);
    expect(screen.queryByRole("button", { name: /Thêm lịch học/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Tạo buổi từ lịch tuần/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Sửa lịch/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Xoá lịch/ })).toBeNull();
  });

  it("chưa có lịch: trạng thái rỗng và nút 'Tạo buổi từ lịch tuần' bị khoá", async () => {
    serve();
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);

    expect(await screen.findByText("Chưa có lịch học hằng tuần")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Tạo buổi từ lịch tuần/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("form lịch: giờ kết thúc không sau giờ bắt đầu thì báo lỗi và KHÔNG gọi API", async () => {
    serve();
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);
    await userEvent.click(await screen.findByRole("button", { name: /Thêm lịch học/ }));

    await pickWeekday("Thứ hai");
    await userEvent.type(screen.getByLabelText("Giờ bắt đầu"), "18:00");
    await userEvent.type(screen.getByLabelText("Giờ kết thúc"), "17:00");
    await userEvent.type(screen.getByLabelText("Áp dụng từ ngày"), "2026-11-02");
    await userEvent.click(screen.getByRole("button", { name: "Thêm lịch" }));

    expect(await screen.findByText("Giờ kết thúc 17:00 phải sau giờ bắt đầu 18:00 (tính theo 24 giờ)")).toBeTruthy();
    expect(mockApi.post).not.toHaveBeenCalled();
  });

  it("lỗi giờ tự biến mất ngay khi sửa giờ kết thúc thành hợp lệ (không cần bấm lưu lại)", async () => {
    serve();
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);
    await userEvent.click(await screen.findByRole("button", { name: /Thêm lịch học/ }));

    await pickWeekday("Thứ hai");
    await userEvent.type(screen.getByLabelText("Giờ bắt đầu"), "1150");
    await userEvent.type(screen.getByLabelText("Giờ kết thúc"), "0050");
    await userEvent.type(screen.getByLabelText("Áp dụng từ ngày"), "2026-11-02");
    await userEvent.click(screen.getByRole("button", { name: "Thêm lịch" }));
    expect(await screen.findByText(/Giờ kết thúc 00:50 phải sau giờ bắt đầu 11:50/)).toBeTruthy();
    // Lỗi gắn vào ô: đọc được bằng trình đọc màn hình và ô có trạng thái lỗi.
    expect(screen.getByLabelText("Giờ kết thúc").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Giờ kết thúc").getAttribute("aria-describedby")).toBe("schedule-end-error");

    await userEvent.clear(screen.getByLabelText("Giờ kết thúc"));
    await userEvent.type(screen.getByLabelText("Giờ kết thúc"), "1250");
    expect(screen.queryByText(/phải sau giờ bắt đầu/)).toBeNull();
    expect(screen.getByLabelText("Giờ kết thúc").getAttribute("aria-invalid")).toBe("false");
    expect(mockApi.post).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Thêm lịch" }));
    await waitFor(() => expect(mockApi.post).toHaveBeenCalledTimes(1));
    expect(mockApi.post.mock.calls[0][1]).toMatchObject({ start_time: "11:50", end_time: "12:50" });
  });

  it("tạo lịch Chủ nhật: gửi day_of_week=0 và đúng tên field backend", async () => {
    serve();
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);
    await userEvent.click(await screen.findByRole("button", { name: /Thêm lịch học/ }));

    await pickWeekday("Chủ nhật");
    await userEvent.type(screen.getByLabelText("Giờ bắt đầu"), "08:30");
    await userEvent.type(screen.getByLabelText("Giờ kết thúc"), "10:00");
    await userEvent.type(screen.getByLabelText("Phòng học (không bắt buộc)"), "P2");
    await userEvent.type(screen.getByLabelText("Áp dụng từ ngày"), "2026-11-02");
    await userEvent.click(screen.getByRole("button", { name: "Thêm lịch" }));

    await waitFor(() =>
      expect(mockApi.post).toHaveBeenCalledWith(`/classes/${CLASS_ID}/schedules`, {
        day_of_week: 0,
        start_time: "08:30",
        end_time: "10:00",
        room: "P2",
        effective_from: "2026-11-02",
        effective_until: undefined,
      })
    );
  });

  it("tạo buổi từ lịch tuần: gửi start_date/end_date tới /sessions/generate", async () => {
    serve({ schedules: [SCHEDULE] });
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);
    await screen.findByText(/Thứ hai/);
    await userEvent.click(screen.getByRole("button", { name: /Tạo buổi từ lịch tuần/ }));

    await userEvent.type(screen.getByLabelText("Từ ngày"), "2026-11-02");
    await userEvent.type(screen.getByLabelText("Đến ngày"), "2026-12-02");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tạo buổi học" }));

    await waitFor(() =>
      expect(mockApi.post).toHaveBeenCalledWith(`/classes/${CLASS_ID}/sessions/generate`, {
        start_date: "2026-11-02",
        end_date: "2026-12-02",
      })
    );
  });

  it("tạo buổi lẻ bị 409 trùng giờ: toast tiếng Việt nêu rõ trùng lịch, form vẫn mở để sửa", async () => {
    serve();
    mockApi.post.mockRejectedValue(new ApiError(409, "UNKNOWN", "buổi học trùng giờ với một buổi khác của lớp này hoặc của giảng viên lớp"));
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);
    await userEvent.click(await screen.findByRole("button", { name: /Thêm buổi học lẻ/ }));

    await userEvent.type(screen.getByLabelText("Ngày học"), "2026-11-05");
    await userEvent.type(screen.getByLabelText("Giờ bắt đầu"), "18:00");
    await userEvent.type(screen.getByLabelText("Giờ kết thúc"), "19:00");
    await userEvent.click(screen.getByRole("button", { name: "Thêm buổi học" }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    const [title, options] = toastError.mock.calls[0];
    expect(title).toBe("Không thể tạo buổi học");
    expect(options.description).toMatch(/^Trùng lịch:.*trùng giờ/);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("xoá lịch có hộp xác nhận rồi gọi DELETE", async () => {
    serve({ schedules: [SCHEDULE] });
    renderWithProviders(<ClassScheduleSection classId={CLASS_ID} canWrite />);
    await userEvent.click(await screen.findByRole("button", { name: "Xoá lịch Thứ hai" }));
    expect(mockApi.delete).not.toHaveBeenCalled();
    // Backend xoá các buổi sắp tới còn nguyên theo lịch: hộp thoại không được nói buổi sinh ra đều được giữ.
    const warning = within(screen.getByRole("dialog")).getByText(/sẽ bị xoá cùng lịch/);
    expect(warning.textContent).toMatch(/chưa điểm danh/);
    expect(warning.textContent).toMatch(/đã diễn ra hoặc đã chỉnh sửa vẫn được giữ lại/);

    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Xoá lịch" }));
    await waitFor(() => expect(mockApi.delete).toHaveBeenCalledWith(`/classes/${CLASS_ID}/schedules/sch1`));
  });
});
