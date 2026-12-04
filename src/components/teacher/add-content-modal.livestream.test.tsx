/**
 * Phase 0 review — finding #1: ô chọn lớp bắt buộc trong modal tạo buổi live.
 * Vòng 3 — M-2: nút bị vô hiệu hoá phải NÓI RÕ lý do (đang tải / lỗi / 0 lớp).
 *
 * Kiểm phần UI: khoá 1 lớp thì modal tự chọn, khoá ≥2 lớp thì nút "Tạo buổi live"
 * bị vô hiệu hoá cho tới khi giáo viên chọn lớp.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { clickTab } from "@/test/utils";
import { describe, expect, it, vi } from "vitest";
import type { Class } from "@/services/class.service";
import { AddContentModal } from "./add-content-modal";

function makeClass(id: string, name: string): Class {
  return { id, name } as Class;
}

const ONE_CLASS = [makeClass("class-a", "Lớp A")];
const TWO_CLASSES = [makeClass("class-a", "Lớp A"), makeClass("class-b", "Lớp B")];

function renderModal(props: Partial<Parameters<typeof AddContentModal>[0]> = {}) {
  return render(
    <AddContentModal
      open
      onOpenChange={vi.fn()}
      onSubmit={vi.fn()}
      lessonId="lesson-1"
      {...props}
    />
  );
}

/**
 * Mở form livestream (bấm tile "Buổi học trực tiếp"), nhập tiêu đề (bắt buộc — QA 261008 T4) rồi
 * sang tab "Lịch trình".
 */
async function openLivestreamForm() {
  await act(async () => {
    clickTab(screen.getByText("Buổi học trực tiếp"));
  });
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Tiêu đề buổi học trực tiếp"), {
      target: { value: "Buổi Q&A" },
    });
  });
  await act(async () => {
    clickTab(screen.getByText("Lịch trình"));
  });
}

function getSubmitButton() {
  return screen.getByRole("button", { name: /tạo buổi học trực tiếp/i });
}

/** Nút gửi có bị chặn bởi thuộc tính `disabled` không (Base UI có thể chỉ set aria). */
function isSubmitDisabled(btn: HTMLElement) {
  return (
    (btn as HTMLButtonElement).disabled ||
    btn.getAttribute("aria-disabled") === "true" ||
    btn.getAttribute("data-disabled") !== null
  );
}

describe("AddContentModal — chọn lớp cho buổi học trực tiếp (finding #1)", () => {
  it("khoá 1 lớp: không hiện ô chọn lớp, nút gửi vẫn bật", async () => {
    renderModal({ courseClasses: ONE_CLASS });
    await openLivestreamForm();

    expect(screen.queryByText(/Lớp học/)).toBeNull();
    expect(isSubmitDisabled(getSubmitButton())).toBe(false);
  });

  it("giờ bắt đầu trống hoặc sai (25:30): nút gửi bị chặn kèm lý do, không bao giờ gửi buổi live thiếu giờ", async () => {
    const onSubmit = vi.fn();
    renderModal({ courseClasses: ONE_CLASS, onSubmit });
    await openLivestreamForm();
    const time = screen.getByLabelText("Giờ bắt đầu") as HTMLInputElement;

    await act(async () => { fireEvent.change(time, { target: { value: "" } }); });
    expect(isSubmitDisabled(getSubmitButton())).toBe(true);
    expect(screen.getByText(/Nhập giờ bắt đầu dạng 24 giờ/)).toBeTruthy();

    await act(async () => { fireEvent.change(time, { target: { value: "2530" } }); });
    expect(time.value).toBe("25:30");
    expect(time.getAttribute("aria-invalid")).toBe("true");
    expect(isSubmitDisabled(getSubmitButton())).toBe(true);
    await act(async () => { fireEvent.click(getSubmitButton()); });
    expect(onSubmit).not.toHaveBeenCalled();

    await act(async () => { fireEvent.change(time, { target: { value: "1950" } }); });
    expect(isSubmitDisabled(getSubmitButton())).toBe(false);
    expect(screen.queryByText(/Nhập giờ bắt đầu dạng 24 giờ/)).toBeNull();
  });

  it("khoá ≥2 lớp: hiện ô chọn lớp và CHẶN gửi khi chưa chọn", async () => {
    const onSubmit = vi.fn();
    renderModal({ courseClasses: TWO_CLASSES, onSubmit });
    await openLivestreamForm();

    // Ô chọn lớp có mặt, đánh dấu bắt buộc.
    expect(screen.getByText(/Lớp học/)).toBeTruthy();
    expect(screen.getByText("Chọn lớp cho buổi học trực tiếp")).toBeTruthy();

    const submit = getSubmitButton();
    expect(isSubmitDisabled(submit)).toBe(true);

    // Bấm dù đã bị vô hiệu hoá cũng không được gửi dữ liệu lên.
    await act(async () => {
      fireEvent.click(submit);
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("khoá ≥2 lớp: sau khi chọn lớp thì gửi được kèm đúng class_id", async () => {
    const onSubmit = vi.fn();
    renderModal({ courseClasses: TWO_CLASSES, onSubmit });
    await openLivestreamForm();

    // Mở select và chọn "Lớp B".
    await act(async () => {
      fireEvent.click(screen.getByText("Chọn lớp cho buổi học trực tiếp"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Lớp B"));
    });

    expect(isSubmitDisabled(getSubmitButton())).toBe(false);

    await act(async () => {
      fireEvent.click(getSubmitButton());
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [submitted] = onSubmit.mock.calls[0] as [{ classId?: string | null; type: string }];
    expect(submitted.type).toBe("livestream");
    expect(submitted.classId).toBe("class-b");
  });

  it("khoá 0 lớp: nút gửi bị vô hiệu hoá VÀ nói rõ khoá chưa có lớp", async () => {
    renderModal({ courseClasses: [] });
    await openLivestreamForm();

    expect(isSubmitDisabled(getSubmitButton())).toBe(true);
    // M-2: trạng thái xám phải đọc được — không còn im lặng.
    expect(screen.getByText("Khoá học chưa có lớp nào")).toBeTruthy();
    expect(screen.getByText(/tạo lớp trước khi lên lịch buổi học trực tiếp/i)).toBeTruthy();
  });

  it("đang tải danh sách lớp: nút chặn kèm lý do, KHÔNG hiện câu 'chưa có lớp'", async () => {
    renderModal({ courseClasses: [], classesLoading: true });
    await openLivestreamForm();

    expect(isSubmitDisabled(getSubmitButton())).toBe(true);
    // Hiện skeleton thuần thị giác + lý do ở footer (M-2).
    expect(screen.getByText("Đang tải danh sách lớp…")).toBeTruthy();
    // Phân biệt được với trạng thái 0 lớp thật.
    expect(screen.queryByText("Khoá học chưa có lớp nào")).toBeNull();
    expect(screen.queryByText("Không tải được danh sách lớp")).toBeNull();
  });

  it("tải lớp lỗi: hiện thông báo + nút thử lại, gọi đúng onRetryClasses", async () => {
    const onRetryClasses = vi.fn();
    renderModal({ courseClasses: [], classesError: true, onRetryClasses });
    await openLivestreamForm();

    expect(isSubmitDisabled(getSubmitButton())).toBe(true);
    expect(screen.getByText("Không tải được danh sách lớp")).toBeTruthy();
    // Không được nhầm với "khoá chưa có lớp" — hai sự thật khác nhau.
    expect(screen.queryByText("Khoá học chưa có lớp nào")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /thử lại/i }));
    });
    expect(onRetryClasses).toHaveBeenCalledTimes(1);
  });

  it("khoá ≥2 lớp chưa chọn: lý do là 'chọn lớp', KHÔNG phải 'chưa có lớp' (L-1)", async () => {
    renderModal({ courseClasses: TWO_CLASSES });
    await openLivestreamForm();

    expect(isSubmitDisabled(getSubmitButton())).toBe(true);
    expect(screen.getByText(/chọn lớp cho buổi học trực tiếp ở trên/i)).toBeTruthy();
    expect(screen.queryByText("Khoá học chưa có lớp nào")).toBeNull();
  });

  it("không còn thu các field backend không nhận (duration / platform / enableReminder)", async () => {
    renderModal({ courseClasses: ONE_CLASS });
    await openLivestreamForm();

    // Tab "Lịch phát sóng" đang mở mặc định — các nhãn cũ phải biến mất.
    expect(screen.queryByText("Thời lượng")).toBeNull();
    expect(screen.queryByText("Nền tảng")).toBeNull();
    expect(screen.queryByText("Thông báo nhắc nhở")).toBeNull();
    // Field backend CÓ nhận thì vẫn giữ.
    expect(screen.getByText("Tự động ghi lại")).toBeTruthy();
  });
});

/**
 * M-7: `staleTime` 30 s nên mở lại modal là refetch; refetch hỏng đặt
 * `classesError` **trong khi cache lớp vẫn còn nguyên**. Trước đây `classesError`
 * được coi là chân lý nên lỗi refetch xoá mất ô chọn lớp (khoá ≥2 lớp) và banner
 * nói sai "chưa xác định được lớp" (khoá 1 lớp, nút gửi vẫn bật).
 */
describe("AddContentModal — refetch lớp hỏng nhưng cache còn lớp (M-7)", () => {
  const STALE_PROPS = { classesError: true } as const;

  it("khoá ≥2 lớp: ô chọn lớp VẪN hiện, không hiện banner chặn", async () => {
    renderModal({ courseClasses: TWO_CLASSES, ...STALE_PROPS });
    await openLivestreamForm();

    // Ô chọn lớp không bị lỗi refetch xoá mất.
    expect(screen.getByText("Chọn lớp cho buổi học trực tiếp")).toBeTruthy();
    // Banner chặn + câu nói sai sự thật đều không được xuất hiện.
    expect(screen.queryByText("Không tải được danh sách lớp")).toBeNull();
    expect(screen.queryByText(/chưa xác định được lớp/i)).toBeNull();
    // Hạ cấp thành banner nhỏ, nói đúng chuyện đang xảy ra.
    expect(screen.getByText(/đang hiển thị dữ liệu lần trước/i)).toBeTruthy();
  });

  it("khoá ≥2 lớp: chọn được lớp từ cache rồi gửi bình thường", async () => {
    const onSubmit = vi.fn();
    renderModal({ courseClasses: TWO_CLASSES, onSubmit, ...STALE_PROPS });
    await openLivestreamForm();

    await act(async () => {
      fireEvent.click(screen.getByText("Chọn lớp cho buổi học trực tiếp"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Lớp B"));
    });

    expect(isSubmitDisabled(getSubmitButton())).toBe(false);
    await act(async () => {
      fireEvent.click(getSubmitButton());
    });

    const [submitted] = onSubmit.mock.calls[0] as [{ classId?: string | null }];
    expect(submitted.classId).toBe("class-b");
  });

  it("khoá 1 lớp: nút gửi vẫn bật, KHÔNG có banner nói 'chưa xác định được lớp'", async () => {
    renderModal({ courseClasses: ONE_CLASS, ...STALE_PROPS });
    await openLivestreamForm();

    expect(isSubmitDisabled(getSubmitButton())).toBe(false);
    // Banner cũ nói sai: lớp nằm sẵn trong cache và đã được tự chọn.
    expect(screen.queryByText(/chưa xác định được lớp/i)).toBeNull();
    expect(screen.queryByText(/chọn lớp cho buổi học trực tiếp ở trên/i)).toBeNull();
  });

  it("banner hạ cấp vẫn có nút thử lại gọi onRetryClasses", async () => {
    const onRetryClasses = vi.fn();
    renderModal({ courseClasses: TWO_CLASSES, onRetryClasses, ...STALE_PROPS });
    await openLivestreamForm();

    // Hai nút "Thử lại" không cùng tồn tại — banner chặn đã biến mất ở nhánh này.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /thử lại/i }));
    });
    expect(onRetryClasses).toHaveBeenCalledTimes(1);
  });
});
