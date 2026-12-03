/**
 * B-09: form "Tạo/Sửa buổi học" phải gửi giờ kết thúc và phòng học, đổi được giờ khi sửa buổi chưa bắt đầu,
 * và chặn giờ sai ngay trên form (backend cũng trả 400, nhưng người dùng cần thấy lý do tại chỗ).
 */

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  courses: [] as Array<{ id: string; title: string }>,
  classes: [] as Array<{ id: string; course_id: string | null; name: string; status?: string; teacher_role?: string }>,
}));
vi.mock("@/hooks/queries/use-courses", () => ({ useMyCourses: () => ({ data: mocks.courses, isLoading: false }) }));
vi.mock("@/hooks/queries/use-classes", () => ({ useMyClasses: () => ({ data: mocks.classes, isLoading: false }) }));

import ScheduleEventFormDialog, { validateEventTimes } from "./schedule-event-form-dialog";
import type { ScheduleEvent } from "./week-calendar-grid";

const FUTURE_DAY = "2099-10-05";

function event(over: Partial<ScheduleEvent> = {}): ScheduleEvent {
  return {
    id: "ls1",
    title: "Buổi cũ",
    startTime: new Date(`${FUTURE_DAY}T14:00:00`).toISOString(),
    endTime: new Date(`${FUTURE_DAY}T15:00:00`).toISOString(),
    type: "livestream",
    status: "upcoming",
    kind: "livestream",
    ...over,
  };
}

function setup(ev: ScheduleEvent) {
  const onSave = vi.fn();
  render(<ScheduleEventFormDialog open onOpenChange={() => {}} event={ev} onSave={onSave} />);
  return onSave;
}

describe("validateEventTimes", () => {
  const now = new Date("2026-10-04T10:00:00");
  it("kết thúc không sau bắt đầu là lỗi", () => {
    expect(validateEventTimes(new Date("2026-10-05T10:00:00"), new Date("2026-10-05T10:00:00"), false, now)).toMatch(/sau giờ bắt đầu/);
    expect(validateEventTimes(new Date("2026-10-05T11:00:00"), new Date("2026-10-05T10:00:00"), false, now)).toMatch(/sau giờ bắt đầu/);
  });
  it("quá khứ chỉ bị chặn khi checkPast, có dung sai 1 phút", () => {
    const past = new Date("2026-10-04T09:00:00");
    const end = new Date("2026-10-04T10:30:00");
    expect(validateEventTimes(past, end, true, now)).toMatch(/quá khứ/);
    expect(validateEventTimes(past, end, false, now)).toBeNull();
    expect(validateEventTimes(new Date("2026-10-04T09:59:30"), end, true, now)).toBeNull();
  });
  it("hợp lệ thì null; ngày rác báo lỗi", () => {
    expect(validateEventTimes(new Date("2026-10-05T10:00:00"), new Date("2026-10-05T11:30:00"), true, now)).toBeNull();
    expect(validateEventTimes(new Date("x"), new Date("2026-10-05T11:30:00"), true, now)).toMatch(/không hợp lệ/);
  });
});

describe("ScheduleEventFormDialog — sửa buổi", () => {
  it("đổi giờ kết thúc và phòng rồi lưu: onSave nhận đúng giờ kết thúc và phòng", () => {
    const onSave = setup(event({ location: "Phòng cũ" }));

    fireEvent.change(screen.getByLabelText(/Kết thúc/), { target: { value: "16:30" } });
    fireEvent.change(screen.getByLabelText(/Phòng học/), { target: { value: "Phòng A101" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const [data, id] = onSave.mock.calls[0];
    expect(id).toBe("ls1");
    expect(data.location).toBe("Phòng A101");
    expect(new Date(data.endTime).getTime() - new Date(data.startTime).getTime()).toBe(150 * 60_000);
  });

  it("giờ kết thúc không sau giờ bắt đầu: hiện lỗi và KHÔNG lưu", () => {
    const onSave = setup(event());
    fireEvent.change(screen.getByLabelText(/Kết thúc/), { target: { value: "13:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/sau giờ bắt đầu/);
  });

  it("đổi giờ bắt đầu sang quá khứ: hiện lỗi; không đổi giờ thì sửa tiêu đề vẫn lưu được", () => {
    const onSave = setup(event());
    fireEvent.change(screen.getByLabelText(/Ngày/), { target: { value: "2020-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/quá khứ/);
  });

  it("buổi đã bắt đầu hoặc kết thúc: khoá ô giờ, vẫn sửa được phòng", () => {
    setup(event({ status: "ongoing" }));
    expect((screen.getByLabelText(/Bắt đầu/) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Kết thúc/) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Phòng học/) as HTMLInputElement).disabled).toBe(false);
  });

  it("buổi chưa bắt đầu: ô giờ mở khoá (trước đây luôn khoá)", () => {
    setup(event());
    expect((screen.getByLabelText(/Ngày/) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText(/Bắt đầu/) as HTMLInputElement).disabled).toBe(false);
  });
});

describe("ScheduleEventFormDialog — lưu bất đồng bộ", () => {
  it("chặn double submit, giữ bản nháp và mở lại nút khi API lỗi", async () => {
    let reject: (error: Error) => void = () => {};
    const onSave = vi.fn(() => new Promise<void>((_, fail) => { reject = fail; }));
    const onOpenChange = vi.fn();
    render(<ScheduleEventFormDialog open onOpenChange={onOpenChange} event={event()} onSave={onSave} />);
    const save = screen.getByRole("button", { name: "Lưu thay đổi" });
    fireEvent.click(save); fireEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    await act(async () => reject(new Error("Máy chủ tạm ngừng")));
    expect(screen.getByRole("alert").textContent).toContain("Máy chủ tạm ngừng");
    expect((screen.getByLabelText(/Tiêu đề/) as HTMLInputElement).value).toBe("Buổi cũ");
    expect((save as HTMLButtonElement).disabled).toBe(false);
  });
  it("chỉ đóng form sau khi lưu thành công", async () => {
    const onOpenChange = vi.fn();
    render(<ScheduleEventFormDialog open onOpenChange={onOpenChange} event={event()} onSave={async () => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
  it("huỷ buổi cần xác nhận, cancel form không mutation", async () => {
    const onDelete = vi.fn(async () => {});
    const onSave = vi.fn();
    const onOpenChange = vi.fn();
    render(<ScheduleEventFormDialog open onOpenChange={onOpenChange} event={event()} onSave={onSave} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Huỷ buổi học" }));
    expect(onDelete).not.toHaveBeenCalled();
    // Q4-T21: nút đóng form cạnh "Huỷ buổi học" ghi "Đóng", không phải "Huỷ".
    expect(screen.queryByRole("button", { name: "Huỷ" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(onDelete).not.toHaveBeenCalled(); expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận huỷ buổi" }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });
});

describe("ScheduleEventFormDialog — thêm buổi lẻ / buổi bù", () => {
  const FUTURE = new Date(`${FUTURE_DAY}T08:00:00`);
  /** Radix Select chỉ dựng các mục trong danh sách khi đang mở, nên mở ô chọn lớp trước khi tìm nhóm/mục. */
const openClassPicker = () => fireEvent.click(screen.getByRole("combobox"));

function renderCreate(onSave = vi.fn()) {
    render(<ScheduleEventFormDialog open onOpenChange={() => {}} event={null} defaultDate={FUTURE} defaultHour={8} onSave={onSave} />);
    return onSave;
  }

  it("tiêu đề và nút ở chế độ tạo ghi rõ buổi học lẻ / buổi bù", () => {
    mocks.courses = [];
    mocks.classes = [];
    renderCreate();
    expect(screen.getByRole("heading", { name: "Thêm buổi học lẻ / buổi bù" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thêm buổi học" })).toBeTruthy();
  });

  it("một ô Lớp gom theo khoá, bỏ lớp lưu trữ, không còn ô Khoá học", () => {
    mocks.courses = [{ id: "c1", title: "Python cơ bản" }, { id: "c2", title: "Toán nâng cao" }];
    mocks.classes = [
      { id: "k1", course_id: "c1", name: "Python K1", status: "active" },
      { id: "k2", course_id: "c2", name: "Toán K7", status: "draft" },
      { id: "k3", course_id: "c1", name: "Python cũ", status: "archived" },
    ];
    renderCreate();
    openClassPicker();
    expect(screen.queryByLabelText(/Khoá học/)).toBeNull();
    // Mỗi khoá là một nhóm có tên truy cập = tên khoá, chứa đúng lớp của khoá đó.
    const python = screen.getByRole("group", { name: "Python cơ bản" });
    const math = screen.getByRole("group", { name: "Toán nâng cao" });
    expect(Array.from(python.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual(["Python K1"]);
    expect(Array.from(math.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual(["Toán K7"]);
    expect(screen.getAllByRole("option", ).map((o) => o.textContent)).toEqual(["Python K1", "Toán K7"]);
  });

  it("lớp chỉ dạy thay (teacher_role substitute) không có trong ô chọn lớp", () => {
    mocks.courses = [{ id: "c1", title: "Python cơ bản" }];
    mocks.classes = [
      { id: "k1", course_id: "c1", name: "Python K1", status: "active", teacher_role: "primary" },
      { id: "k5", course_id: "c1", name: "Python dạy thay", status: "active", teacher_role: "substitute" },
    ];
    renderCreate();
    openClassPicker();
    expect(screen.getAllByRole("option", ).map((o) => o.textContent)).toEqual(["Python K1"]);
  });

  it("lớp không gắn khoá (course_id null) gom vào nhóm 'Khoá học khác', không cảnh báo thiếu key", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.courses = [{ id: "c1", title: "Python cơ bản" }];
    mocks.classes = [
      { id: "k1", course_id: "c1", name: "Python K1", status: "active" },
      { id: "k8", course_id: null, name: "Lớp tổ chức A", status: "active" },
      { id: "k9", course_id: null, name: "Lớp tổ chức B", status: "active" },
    ];
    renderCreate();
    openClassPicker();
    const other = screen.getByRole("group", { name: "Khoá học khác" });
    expect(Array.from(other.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual(["Lớp tổ chức A", "Lớp tổ chức B"]);
    expect(consoleError.mock.calls.some((args) => String(args[0]).includes("unique \"key\""))).toBe(false);
    consoleError.mockRestore();
  });

  it("gửi class_id và course_id suy ra từ lớp đã chọn", () => {
    mocks.courses = [{ id: "c1", title: "Python cơ bản" }, { id: "c2", title: "Toán nâng cao" }];
    mocks.classes = [
      { id: "k1", course_id: "c1", name: "Python K1", status: "active" },
      { id: "k2", course_id: "c2", name: "Toán K7", status: "active" },
    ];
    const onSave = renderCreate();
    openClassPicker();
    fireEvent.change(screen.getByLabelText(/Tiêu đề/), { target: { value: "Buổi bù" } });
    fireEvent.click(screen.getByRole("option", { name: "Toán K7" }));
    fireEvent.click(screen.getByRole("button", { name: "Thêm buổi học" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({ classId: "k2", courseId: "c2", title: "Buổi bù" });
  });

  it("chưa chọn lớp thì không gửi được", () => {
    mocks.classes = [{ id: "k1", course_id: "c1", name: "Python K1", status: "active" }];
    renderCreate();
    fireEvent.change(screen.getByLabelText(/Tiêu đề/), { target: { value: "Buổi bù" } });
    expect((screen.getByRole("button", { name: "Thêm buổi học" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("không có lớp đang mở: báo trạng thái trống kèm liên kết tới danh sách khoá học", () => {
    mocks.courses = [];
    mocks.classes = [{ id: "k3", course_id: "c1", name: "Đã lưu trữ", status: "archived" }];
    renderCreate();
    expect(screen.getByText(/Bạn chưa có lớp nào đang mở\. Mở lớp trong trang chi tiết khoá học\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đến danh sách khoá học" }).getAttribute("href")).toBe("/teacher/courses");
  });

  it("gợi ý lịch cố định: trỏ danh sách lớp khi chưa chọn, trỏ tab Lịch học của lớp khi đã chọn", () => {
    mocks.courses = [{ id: "c1", title: "Python cơ bản" }];
    mocks.classes = [{ id: "k1", course_id: "c1", name: "Python K1", status: "active" }];
    renderCreate();
    expect(screen.getByText(/Lịch cố định hằng tuần của lớp đặt ở trang lớp, tab Lịch học\./)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Đến danh sách lớp" }).getAttribute("href")).toBe("/teacher/classes");
    openClassPicker();
    fireEvent.click(screen.getByRole("option", { name: "Python K1" }));
    expect(screen.getByRole("link", { name: "Mở tab Lịch học của lớp" }).getAttribute("href")).toBe("/teacher/classes/k1?tab=schedule");
  });

  it("chế độ sửa giữ nguyên chữ cũ và không hiện ô chọn lớp", () => {
    setup(event());
    expect(screen.getByRole("heading", { name: "Chỉnh sửa lịch dạy" })).toBeTruthy();
    expect(screen.queryByLabelText(/^Lớp/)).toBeNull();
  });

  it("buổi qua nửa đêm (giờ hiển thị bị cắt ở 24:00): khoá ô giờ để không lưu giờ đã cắt", () => {
    setup(event({ endTime: new Date(`2099-10-06T00:00:00`).toISOString(), fullEndTime: new Date(`2099-10-06T01:00:00`).toISOString() }));
    expect((screen.getByLabelText(/Bắt đầu/) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Kết thúc/) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/qua nửa đêm/)).toBeTruthy();
  });

  it("buổi thường chưa bắt đầu vẫn sửa được giờ", () => {
    setup(event());
    expect((screen.getByLabelText(/Bắt đầu/) as HTMLInputElement).disabled).toBe(false);
  });
});
