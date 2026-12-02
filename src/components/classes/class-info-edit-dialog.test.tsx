import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { ApiError } from "@/lib/errors";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { classService } from "@/services/class.service";
import { ClassInfoEditDialog } from "./class-info-edit-dialog";

const cls = {
  id: "k1",
  name: "Lớp K1",
  description: "Tối thứ 4",
  max_students: 30,
  start_date: "2026-12-02",
  end_date: "2027-01-30",
  student_count: 12,
};

function setup() {
  const onOpenChange = vi.fn();
  renderWithQuery(<ClassInfoEditDialog cls={cls} open onOpenChange={onOpenChange} />);
  return { onOpenChange };
}

describe("ClassInfoEditDialog", () => {
  it("điền sẵn thông tin lớp; lưu chỉ gửi trường đã đổi qua PUT /classes/:id rồi đóng hộp", async () => {
    const update = vi.spyOn(classService, "updateByClassId").mockResolvedValue({ ...cls, course_id: "c1", name: "Lớp K2" });
    const { onOpenChange } = setup();
    expect((screen.getByLabelText("Tên lớp *") as HTMLInputElement).value).toBe("Lớp K1");
    expect((screen.getByLabelText("Ngày bắt đầu") as HTMLInputElement).value).toBe("2026-12-02");
    fireEvent.change(screen.getByLabelText("Tên lớp *"), { target: { value: "Lớp K2" } });
    fireEvent.change(screen.getByLabelText("Sĩ số tối đa"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(update).toHaveBeenCalledWith("k1", { name: "Lớp K2", max_students: 40 }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("sĩ số nhỏ hơn số học viên đang có: báo dưới ô, không gọi API", () => {
    const update = vi.spyOn(classService, "updateByClassId");
    update.mockClear();
    setup();
    fireEvent.change(screen.getByLabelText("Sĩ số tối đa"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(screen.getByText("Lớp đang có 12 học viên nên sĩ số tối đa không được nhỏ hơn 12.")).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it("ngày kết thúc trước ngày bắt đầu: báo dưới ô", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Ngày kết thúc"), { target: { value: "2026-11-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(screen.getByText("Ngày kết thúc không được trước ngày bắt đầu.")).toBeTruthy();
  });

  it("backend từ chối (vd lớp đã lưu trữ): câu tiếng Việt trong hộp, hộp vẫn mở", async () => {
    vi.spyOn(classService, "updateByClassId").mockRejectedValueOnce(new ApiError(409, "CLASS_ARCHIVED", "class archived"));
    const { onOpenChange } = setup();
    fireEvent.change(screen.getByLabelText("Tên lớp *"), { target: { value: "Lớp mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Lớp đã lưu trữ");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it.each([
    ["CLASS_CAPACITY_BELOW_ENROLLED", "Sĩ số tối đa", "Lớp đang có 12 học viên nên sĩ số tối đa không được nhỏ hơn 12."],
    ["CLASS_INVALID_DATE_RANGE", "Ngày kết thúc", "Ngày kết thúc không được trước ngày bắt đầu."],
  ])("422 %s: câu tiếng Việt ngay dưới ô %s, hộp vẫn mở", async (code, label, message) => {
    vi.spyOn(classService, "updateByClassId").mockRejectedValueOnce(new ApiError(422, code, "invalid"));
    const { onOpenChange } = setup();
    fireEvent.change(screen.getByLabelText("Tên lớp *"), { target: { value: "Lớp mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText(label).getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("nơi gọi dựng lại object `cls` (cùng giá trị) khi hộp đang mở: chữ đang gõ không bị xoá", () => {
    const { rerender } = renderWithQuery(<ClassInfoEditDialog cls={{ ...cls }} open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Tên lớp *"), { target: { value: "Đang gõ dở" } });
    rerender(<ClassInfoEditDialog cls={{ ...cls }} open onOpenChange={vi.fn()} />);
    expect((screen.getByLabelText("Tên lớp *") as HTMLInputElement).value).toBe("Đang gõ dở");
  });

  it("đóng rồi mở lại: lấy thông tin mới nhất của lớp, bỏ chữ cũ", () => {
    const { rerender } = renderWithQuery(<ClassInfoEditDialog cls={cls} open onOpenChange={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Tên lớp *"), { target: { value: "Bỏ dở" } });
    rerender(<ClassInfoEditDialog cls={{ ...cls, name: "Lớp K1 mới" }} open={false} onOpenChange={vi.fn()} />);
    rerender(<ClassInfoEditDialog cls={{ ...cls, name: "Lớp K1 mới" }} open onOpenChange={vi.fn()} />);
    expect((screen.getByLabelText("Tên lớp *") as HTMLInputElement).value).toBe("Lớp K1 mới");
  });

  it("xoá trắng ngày/sĩ số đã đặt: báo lỗi dưới ô, không gọi API, không đóng hộp", () => {
    const update = vi.spyOn(classService, "updateByClassId");
    update.mockClear();
    const { onOpenChange } = setup();
    fireEvent.change(screen.getByLabelText("Ngày bắt đầu"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Sĩ số tối đa"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(screen.getByText("Không xoá được ngày đã đặt, hãy chọn ngày khác.")).toBeTruthy();
    expect(screen.getByText("Không xoá được sĩ số đã đặt, hãy chọn giá trị khác.")).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
