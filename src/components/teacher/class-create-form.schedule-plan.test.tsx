import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { ApiError } from "@/lib/errors";
import { vnToday } from "@/lib/class-session-paging";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
// Ô chọn tổ chức đọc vai của người dùng: không liên quan tới lịch.
vi.mock("@/components/teacher/class-organization-field", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/teacher/class-organization-field")>()),
  ClassOrganizationField: () => null,
}));

import { classService, type Class } from "@/services/class.service";
import { schedulePlanService, type ScheduleProposal } from "@/services/schedule-plan.service";
import { ClassCreateForm } from "./class-create-form";

function plusDays(n: number): string {
  const d = new Date(`${vnToday(new Date())}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const lesson = (id: string) => ({ id, title: `Bài ${id}`, section_id: "s1", section_title: "Chương 1" });
const proposal = (): ScheduleProposal => ({
  course_id: "c1",
  start_date: plusDays(0),
  end_date: plusDays(14),
  lesson_count: 2,
  lessons_per_session: 1,
  session_count: 2,
  slots: [],
  sessions: [
    { session_number: 1, date: plusDays(7), day_of_week: 1, start_time: "18:00", end_time: "20:00", lesson_id: "a", lessons: [lesson("a")], conflict: true },
    { session_number: 2, date: plusDays(14), day_of_week: 1, start_time: "18:00", end_time: "20:00", lesson_id: "b", lessons: [lesson("b")], conflict: false },
  ],
});
const created = { id: "k1", name: "Lớp K1" } as Class;
const saved = { class_id: "k1", start_date: plusDays(7), end_date: plusDays(14), session_count: 2, schedules: [], sessions: [] };

async function setupWithProposal() {
  const onCreated = vi.fn();
  renderWithQuery(<ClassCreateForm courseId="c1" deliveryMode="cohort" onCreated={onCreated} />);
  fireEvent.change(screen.getByLabelText("Tên lớp *"), { target: { value: "Lớp K1" } });
  fireEvent.click(screen.getByRole("button", { name: "Xem đề xuất" }));
  await screen.findByRole("table");
  // The editor publishes its draft to the parent in an effect. Wait for that
  // state before interacting with the parent submit button on a busy test run.
  await screen.findByRole("button", { name: "Tạo lớp và xác nhận lịch" });
  return { onCreated };
}

describe("ClassCreateForm: lịch theo khung chương trình", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(schedulePlanService, "propose").mockResolvedValue(proposal());
  });

  it("buổi trùng lịch dạy chặn tạo lớp; sửa giờ xong thì tạo lớp rồi xác nhận lịch cho đúng lớp vừa tạo", async () => {
    const create = vi.spyOn(classService, "create").mockResolvedValue(created);
    const confirm = vi.spyOn(schedulePlanService, "confirm").mockResolvedValue(saved);
    const { onCreated } = await setupWithProposal();
    expect(schedulePlanService.propose).toHaveBeenCalledWith(expect.objectContaining({ course_id: "c1" }));
    expect(screen.getByText(/Trùng giờ một buổi bạn đang dạy/)).toBeTruthy();
    const submit = screen.getByRole("button", { name: "Tạo lớp và xác nhận lịch" });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Giờ bắt đầu buổi 1"), { target: { value: "14:00" } });
    fireEvent.change(screen.getByLabelText("Giờ kết thúc buổi 1"), { target: { value: "16:00" } });
    await waitFor(() => expect((submit as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(submit);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(create).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith("k1", expect.objectContaining({
      sessions: [
        { date: plusDays(7), start_time: "14:00", end_time: "16:00", lesson_id: "a" },
        { date: plusDays(14), start_time: "18:00", end_time: "20:00", lesson_id: "b" },
      ],
    }));
  });

  it("xác nhận lỗi sau khi lớp đã tạo: giữ bản lịch, tô dòng bị từ chối, lưu lại cho đúng lớp mà không tạo lớp mới", async () => {
    vi.spyOn(schedulePlanService, "propose").mockResolvedValue({ ...proposal(), sessions: proposal().sessions.map((s) => ({ ...s, conflict: false })) });
    const create = vi.spyOn(classService, "create").mockResolvedValue(created);
    const confirm = vi.spyOn(schedulePlanService, "confirm")
      .mockRejectedValueOnce(new ApiError(409, "SESSION_OVERLAP", "Buổi thứ 2 trùng giờ với một buổi khác.", undefined, { index: 1, code: "SESSION_OVERLAP" }))
      .mockResolvedValueOnce(saved);
    const { onCreated } = await setupWithProposal();
    fireEvent.click(screen.getByRole("button", { name: "Tạo lớp và xác nhận lịch" }));
    await screen.findByText(/nhưng lịch chưa lưu được/);
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Giờ bắt đầu buổi 2").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Tên lớp *").matches(":disabled")).toBe(true);
    const retry = screen.getByRole("button", { name: "Lưu lịch cho lớp" });
    fireEvent.change(screen.getByLabelText("Giờ bắt đầu buổi 2"), { target: { value: "08:00" } });
    fireEvent.change(screen.getByLabelText("Giờ kết thúc buổi 2"), { target: { value: "10:00" } });
    expect(screen.getByLabelText("Giờ bắt đầu buổi 2").getAttribute("aria-invalid")).toBe("false");
    fireEvent.click(retry);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(create).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm.mock.calls[1][0]).toBe("k1");
  });

  it("dòng lỗi chặn tạo lớp, Bỏ lịch thì chỉ tạo lớp; thêm và xoá buổi", async () => {
    vi.spyOn(schedulePlanService, "propose").mockResolvedValue({ ...proposal(), sessions: proposal().sessions.map((s) => ({ ...s, conflict: false })) });
    const create = vi.spyOn(classService, "create").mockResolvedValue(created);
    const confirm = vi.spyOn(schedulePlanService, "confirm");
    const { onCreated } = await setupWithProposal();
    const table = screen.getByRole("table");
    fireEvent.click(screen.getByRole("button", { name: "Thêm buổi" }));
    expect(within(table).getAllByRole("row")).toHaveLength(4); // tiêu đề + 3 buổi
    expect((screen.getByLabelText("Ngày buổi 3") as HTMLInputElement).value).toBe(plusDays(21));
    fireEvent.click(screen.getByRole("button", { name: "Xoá buổi 3" }));
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    fireEvent.change(screen.getByLabelText("Ngày buổi 2"), { target: { value: "" } });
    expect(await screen.findByText(/Lịch còn buổi cần sửa/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Tạo lớp và xác nhận lịch" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Bỏ lịch" }));
    const plain = await screen.findByRole("button", { name: "Tạo lớp" });
    fireEvent.click(plain);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
    expect(create).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();
  });
});
