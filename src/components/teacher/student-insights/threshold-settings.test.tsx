/** B4 "Ngưỡng cảnh báo": nhãn kế thừa / ghi đè, kiểm miền ở client, lỗi INVALID_ALERT_THRESHOLD (field/min/max), tính lại. */
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test-utils/query-wrapper";
import { BusinessApiError } from "@/services/business-request";
import { CLASS_A, CLASS_B, DEFAULT_THRESHOLDS, makeThresholds } from "./test-fixtures";

const svc = vi.hoisted(() => ({
  getThresholds: vi.fn(),
  putThresholds: vi.fn(),
  deleteThresholds: vi.fn(),
  recompute: vi.fn(),
  listStudents: vi.fn(),
}));

vi.mock("@/services/student-insight.service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/student-insight.service")>();
  return { ...actual, studentInsightService: { ...actual.studentInsightService, ...svc } };
});
vi.mock("@/hooks/queries/use-classes", () => ({
  useMyClasses: () => ({ data: [CLASS_A, CLASS_B].map((c) => ({ ...c, teacher_role: "primary" })), isLoading: false }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// eslint-disable-next-line import/first
import { ThresholdForm, ThresholdSettings } from "./threshold-settings";

const classTarget = { scope: "class" as const, classId: CLASS_A.id };

/** Lớp ghi đè "vắng liên tiếp" = 2 (cấp trên 3); các trường khác kế thừa từ Toàn bộ/Mặc định. */
const classData = makeThresholds({
  values: { ...makeThresholds().values, absent_consecutive: 2 },
  inherited: { ...DEFAULT_THRESHOLDS, absent_consecutive: 3 },
  effective: { ...DEFAULT_THRESHOLDS, absent_consecutive: 2 },
  sources: { absent_consecutive: "class", missed_consecutive: "teacher", inactive_days: "default", absent_enabled: "default" },
});

const input = (name: RegExp) => screen.getByRole("textbox", { name }) as HTMLInputElement;

beforeEach(() => {
  vi.clearAllMocks();
  svc.putThresholds.mockImplementation(async (_t, values) => ({ ...classData, values }));
  svc.recompute.mockResolvedValue({ class_id: CLASS_A.id, opened: 0, updated: 1, closed: 0 });
});

describe("ThresholdForm", () => {
  it("ô có giá trị = ghi đè (kèm giá trị cấp trên); ô trống = kế thừa, placeholder là giá trị kế thừa", () => {
    renderWithQuery(<ThresholdForm data={classData} target={classTarget} targetName="Lớp K11-B" />);
    expect(input(/Số buổi vắng liên tiếp/).value).toBe("2");
    expect(screen.getByText("ghi đè (cấp trên: 3)")).toBeTruthy();
    expect(input(/Số bài bỏ liên tiếp/).value).toBe("");
    expect(input(/Số bài bỏ liên tiếp/).placeholder).toBe("2");
    expect(screen.getByText("kế thừa từ Toàn bộ: 2")).toBeTruthy();
    expect(screen.getByText("kế thừa từ Mặc định: 7")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xoá ghi đè của lớp này" })).toBeTruthy();
  });

  it("giá trị ngoài miền bị chặn ở client, không gửi PUT", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ThresholdForm data={classData} target={classTarget} targetName="Lớp K11-B" />);
    await user.clear(input(/Số buổi vắng liên tiếp/));
    await user.type(input(/Số buổi vắng liên tiếp/), "25");
    await user.click(screen.getByRole("button", { name: "Lưu" }));

    expect(svc.putThresholds).not.toHaveBeenCalled();
    expect(input(/Số buổi vắng liên tiếp/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Nhập số nguyên từ 1 đến 20.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("ngoài khoảng cho phép");
  });

  it("ô nhập chữ: gõ ký tự không phải số báo lỗi, không bị coi là để trống (kế thừa)", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ThresholdForm data={classData} target={classTarget} targetName="Lớp K11-B" />);
    expect(input(/Số ngày không học/).getAttribute("inputmode")).toBe("numeric");
    await user.type(input(/Số ngày không học/), "7a");
    await user.click(screen.getByRole("button", { name: "Lưu" }));
    expect(svc.putThresholds).not.toHaveBeenCalled();
    expect(screen.getByText("Nhập số nguyên từ 2 đến 60.")).toBeTruthy();
  });

  it("400 INVALID_ALERT_THRESHOLD: hiện lỗi đúng ô theo field/min/max của backend", async () => {
    svc.putThresholds.mockRejectedValue(
      new BusinessApiError(400, "INVALID_ALERT_THRESHOLD", "Giá trị inactive_days phải trong khoảng 2-60.", undefined, undefined, {
        code: "INVALID_ALERT_THRESHOLD",
        field: "inactive_days",
        min: 2,
        max: 60,
      })
    );
    const user = userEvent.setup();
    renderWithQuery(<ThresholdForm data={classData} target={classTarget} targetName="Lớp K11-B" />);
    await user.type(input(/Số ngày không học/), "30");
    await user.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(input(/Số ngày không học/).getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByText("Nhập số nguyên từ 2 đến 60.")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Số ngày không học phải trong khoảng 2–60.");
  });

  it("lưu: ô trống gửi null (kế thừa), số gửi số; sau đó Tính lại ngay theo lớp, 429 báo tiếng Việt", async () => {
    const user = userEvent.setup();
    renderWithQuery(<ThresholdForm data={classData} target={classTarget} targetName="Lớp K11-B" />);
    await user.type(input(/Số bài bỏ liên tiếp/), "4");
    await user.click(screen.getByRole("switch", { name: /AI đánh dấu/ }));
    await user.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(svc.putThresholds).toHaveBeenCalledTimes(1));
    const [target, values] = svc.putThresholds.mock.calls[0];
    expect(target).toEqual(classTarget);
    expect(values).toMatchObject({
      absent_consecutive: 2,
      missed_consecutive: 4,
      inactive_days: null,
      absent_enabled: null,
      ai_needs_attention_enabled: false,
    });
    expect(await screen.findByText(/Đã lưu. Ngưỡng mới áp dụng/)).toBeTruthy();

    svc.recompute.mockRejectedValueOnce(new BusinessApiError(429, "ERR_RATE_LIMITED", "x"));
    await user.click(screen.getByRole("button", { name: "Tính lại ngay" }));
    await waitFor(() => expect(svc.recompute).toHaveBeenCalledWith(CLASS_A.id));
    expect(await screen.findByText("Lớp này vừa được tính lại. Vui lòng thử lại sau 1 phút.")).toBeTruthy();
  });

  it("Bỏ ghi đè công tắc đưa về kế thừa; Xoá ghi đè gọi DELETE cấp lớp", async () => {
    const overrideSwitch = makeThresholds({
      ...classData,
      values: { ...classData.values, absent_enabled: false },
    });
    svc.deleteThresholds.mockResolvedValue(makeThresholds());
    const user = userEvent.setup();
    renderWithQuery(<ThresholdForm data={overrideSwitch} target={classTarget} targetName="Lớp K11-B" />);
    expect(screen.getByText(/Tắt · ghi đè \(Mặc định: bật\)/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Bỏ ghi đè" }));
    expect(screen.getByText(/Bật · kế thừa từ Mặc định/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Xoá ghi đè của lớp này" }));
    await waitFor(() => expect(svc.deleteThresholds).toHaveBeenCalledWith(classTarget));
  });
});

describe("ThresholdSettings", () => {
  it("mặc định cấp Toàn bộ: tải ngưỡng giảng viên, kế thừa từ Mặc định", async () => {
    svc.getThresholds.mockResolvedValue(makeThresholds({ scope: "teacher", class_id: undefined }));
    renderWithQuery(<ThresholdSettings />);
    expect((await screen.findAllByText("kế thừa từ Mặc định: 2")).length).toBe(2);
    await waitFor(() => expect(svc.getThresholds).toHaveBeenCalledWith({ scope: "teacher" }));
    expect(screen.getByRole("button", { name: "Khôi phục mặc định" })).toBeTruthy();
    expect(screen.getByText(/Đang sửa:/).textContent).toContain("Toàn bộ lớp của bạn");
  });

  it("mở từ hồ sơ (?class_id&student_id): cấp Học viên, gọi đúng route học viên", async () => {
    svc.listStudents.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100 });
    svc.getThresholds.mockResolvedValue(makeThresholds({ scope: "student", student_id: "s1" }));
    renderWithQuery(<ThresholdSettings initialClassId={CLASS_A.id} initialStudentId="s1" />);
    await waitFor(() =>
      expect(svc.getThresholds).toHaveBeenCalledWith({ scope: "student", classId: CLASS_A.id, studentId: "s1" })
    );
    expect(await screen.findByRole("button", { name: "Xoá ghi đè của học viên này" })).toBeTruthy();
  });

  it("đổi cấp khi còn thay đổi chưa lưu: hỏi trước, huỷ thì ở lại", async () => {
    svc.getThresholds.mockResolvedValue(makeThresholds({ scope: "teacher", class_id: undefined }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderWithQuery(<ThresholdSettings />);
    await user.type(await screen.findByRole("textbox", { name: /Số ngày không học/ }), "9");
    await user.click(screen.getByRole("radio", { name: "Lớp" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Đang sửa:/).textContent).toContain("Toàn bộ lớp của bạn");

    confirm.mockReturnValue(true);
    await user.click(screen.getByRole("radio", { name: "Lớp" }));
    expect(await screen.findByText("Chọn một lớp để xem và sửa ngưỡng.")).toBeTruthy();
  });

  it("cấp Học viên: ô tìm gửi q lên server (lớp đông hơn 100)", async () => {
    svc.listStudents.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 100 });
    svc.getThresholds.mockResolvedValue(makeThresholds({ scope: "class" }));
    const user = userEvent.setup();
    renderWithQuery(<ThresholdSettings initialClassId={CLASS_A.id} />);
    await user.click(await screen.findByRole("radio", { name: "Học viên" }));
    await user.type(screen.getByRole("textbox", { name: "Tìm học viên trong lớp" }), "khoi");
    await waitFor(() =>
      expect(svc.listStudents).toHaveBeenLastCalledWith(expect.objectContaining({ class_id: CLASS_A.id, q: "khoi", page_size: 100 }))
    );
  });

  it("403 NOT_TEACHER: báo bằng tiếng Việt kèm Thử lại", async () => {
    svc.getThresholds.mockRejectedValue(new BusinessApiError(403, "NOT_TEACHER", "x"));
    renderWithQuery(<ThresholdSettings />);
    expect((await screen.findByRole("alert")).textContent).toContain("Chỉ giảng viên mới cài được ngưỡng cảnh báo.");
  });
});
