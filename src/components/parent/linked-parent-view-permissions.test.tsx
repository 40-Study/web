/**
 * Học sinh bật/tắt quyền xem của từng phụ huynh ở /settings/family: mỗi phụ huynh có ba công tắc có
 * nhãn riêng, bấm là đổi ngay (lạc quan) và gọi PATCH /family/parents/:id/permissions với đúng một
 * quyền; backend từ chối thì công tắc trở về trạng thái cũ và hiện đúng một toast lỗi.
 */

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api-client", async () => {
  const { mockApi } = await import("@/test/mock-api");
  return { api: mockApi };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import { ApiError } from "@/lib/errors";
import { createAppQueryClient } from "@/lib/query-client";
import { envelope, mockApi, resetMockApi } from "@/test/mock-api";
import { renderWithProviders } from "@/test/utils";
import { LinkedParentsList } from "./linked-parents-list";

const me = {
  id: "p-1", username: "me", full_name: "Mẹ Lan", email: "me@demo.com", relationship: "parent",
  can_view_progress: true, can_view_grades: true, can_view_attendance: false,
};
const bo = {
  id: "p-2", username: "bo", full_name: "Bố Hùng", email: "bo@demo.com", relationship: "parent",
  can_view_progress: true, can_view_grades: true, can_view_attendance: true,
};

function renderList() {
  // Client với mặc định của app (có toast lỗi mutation mặc định) để bắt được toast trùng.
  const queryClient = createAppQueryClient();
  queryClient.setDefaultOptions({ ...queryClient.getDefaultOptions(), queries: { retry: false } });
  return renderWithProviders(<LinkedParentsList />, { queryClient });
}

const toggle = (name: string) => screen.getByRole("switch", { name }) as HTMLButtonElement;
/** Radix Switch là <button role="switch">: trạng thái bật nằm ở aria-checked, không phải thuộc tính checked của input. */
const isOn = (name: string) => toggle(name).getAttribute("aria-checked") === "true";

beforeEach(() => {
  resetMockApi();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
  mockApi.get.mockResolvedValue(envelope([me, bo]));
});

describe("LinkedParentViewPermissions", () => {
  it("mỗi phụ huynh có ba công tắc có nhãn, mô tả và đúng trạng thái từ backend", async () => {
    renderList();
    expect(await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Quyền xem của Bố Hùng" })).toBeTruthy();

    expect(isOn("Xem tiến độ học - Mẹ Lan")).toBe(true);
    expect(isOn("Xem điểm số - Mẹ Lan")).toBe(true);
    expect(isOn("Xem chuyên cần - Mẹ Lan")).toBe(false);
    expect(isOn("Xem chuyên cần - Bố Hùng")).toBe(true);

    const grades = toggle("Xem điểm số - Mẹ Lan");
    const description = document.getElementById(grades.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toBe("Điểm bài tập, bài kiểm tra và nhận xét sau buổi học.");
    expect(screen.getAllByRole("switch")).toHaveLength(6);
  });

  it("tắt một quyền: đổi ngay, gửi đúng quyền đó cho đúng phụ huynh, không toast khi thành công", async () => {
    let resolvePatch: (value: unknown) => void = () => {};
    mockApi.patch.mockReturnValue(new Promise((resolve) => (resolvePatch = resolve)));
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });

    fireEvent.click(toggle("Xem điểm số - Mẹ Lan"));

    // Lạc quan: công tắc đã tắt khi backend CHƯA trả lời; phụ huynh kia và quyền khác không đổi.
    await waitFor(() => expect(isOn("Xem điểm số - Mẹ Lan")).toBe(false));
    expect(mockApi.patch).toHaveBeenCalledWith("/family/parents/p-1/permissions", { can_view_grades: false });
    expect(isOn("Xem tiến độ học - Mẹ Lan")).toBe(true);
    expect(isOn("Xem điểm số - Bố Hùng")).toBe(true);

    // Đang lưu: công tắc của phụ huynh này mờ đi + aria-disabled (vẫn focus được); phụ huynh kia không đổi.
    await waitFor(() => expect(toggle("Xem điểm số - Mẹ Lan").getAttribute("aria-disabled")).toBe("true"));
    expect(toggle("Xem điểm số - Mẹ Lan").disabled).toBe(false);
    expect(toggle("Xem điểm số - Mẹ Lan").className).toContain("opacity-60");
    expect(toggle("Xem điểm số - Bố Hùng").getAttribute("aria-disabled")).toBe("false");

    resolvePatch(envelope({ ...me, can_view_grades: false }));
    await waitFor(() => expect(toggle("Xem điểm số - Mẹ Lan").getAttribute("aria-disabled")).toBe("false"));
    expect(isOn("Xem điểm số - Mẹ Lan")).toBe(false);
    expect(toggle("Xem điểm số - Mẹ Lan").className).not.toContain("opacity-60");
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("bấm vào chữ của nhãn cũng bật/tắt công tắc", async () => {
    mockApi.patch.mockResolvedValue(envelope({ ...me, can_view_grades: false }));
    renderList();
    const group = await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });

    fireEvent.click(within(group).getByText("Xem điểm số"));

    await waitFor(() => expect(isOn("Xem điểm số - Mẹ Lan")).toBe(false));
    expect(mockApi.patch).toHaveBeenCalledWith("/family/parents/p-1/permissions", { can_view_grades: false });
  });

  it("công tắc chuyên cần nói đúng những gì bị ẩn khi tắt", async () => {
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });
    const attendance = toggle("Xem chuyên cần - Mẹ Lan");
    expect(document.getElementById(attendance.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "Điểm danh và chuyên cần của bạn. Khi tắt, phụ huynh cũng không xem được thời khoá biểu tuần; buổi học sắp tới vẫn hiện.",
    );
  });

  it("bật lại một quyền đang tắt gửi giá trị true", async () => {
    mockApi.patch.mockResolvedValue(envelope({ ...me, can_view_attendance: true }));
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });

    fireEvent.click(toggle("Xem chuyên cần - Mẹ Lan"));

    await waitFor(() => expect(isOn("Xem chuyên cần - Mẹ Lan")).toBe(true));
    expect(mockApi.patch).toHaveBeenCalledWith("/family/parents/p-1/permissions", { can_view_attendance: true });
  });

  it("backend từ chối: công tắc trở về trạng thái cũ và hiện đúng một toast lỗi của backend", async () => {
    let rejectPatch: (reason: unknown) => void = () => {};
    mockApi.patch.mockReturnValue(new Promise((_resolve, reject) => (rejectPatch = reject)));
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });

    fireEvent.click(toggle("Xem tiến độ học - Mẹ Lan"));
    await waitFor(() => expect(isOn("Xem tiến độ học - Mẹ Lan")).toBe(false));

    rejectPatch(new ApiError(404, "LINK_NOT_FOUND", "Không tìm thấy liên kết đang hoạt động."));

    await waitFor(() => expect(isOn("Xem tiến độ học - Mẹ Lan")).toBe(true));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy liên kết đang hoạt động.");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("đang lưu thì bỏ qua lần bấm tiếp theo của cùng phụ huynh, không gửi yêu cầu thứ hai", async () => {
    mockApi.patch.mockReturnValue(new Promise(() => {}));
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });

    fireEvent.click(toggle("Xem điểm số - Mẹ Lan"));
    await waitFor(() => expect(toggle("Xem điểm số - Mẹ Lan").getAttribute("aria-busy")).toBe("true"));
    fireEvent.click(toggle("Xem tiến độ học - Mẹ Lan"));

    expect(mockApi.patch).toHaveBeenCalledTimes(1);
    expect(isOn("Xem tiến độ học - Mẹ Lan")).toBe(true);
  });

  it("học sinh dưới 18 (managed_by_parent): quyền đang bật bị khoá, quyền đang tắt vẫn bật được, ẩn nút huỷ", async () => {
    mockApi.get.mockResolvedValue(envelope([{ ...me, managed_by_parent: true }]));
    mockApi.patch.mockResolvedValue(envelope({ ...me, managed_by_parent: true, can_view_attendance: true }));
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Mẹ Lan" });

    expect(toggle("Xem tiến độ học - Mẹ Lan").disabled).toBe(true);
    expect(toggle("Xem điểm số - Mẹ Lan").disabled).toBe(true);
    fireEvent.click(toggle("Xem tiến độ học - Mẹ Lan"));
    expect(mockApi.patch).not.toHaveBeenCalled();

    expect(toggle("Xem chuyên cần - Mẹ Lan").disabled).toBe(false);
    fireEvent.click(toggle("Xem chuyên cần - Mẹ Lan"));
    await waitFor(() =>
      expect(mockApi.patch).toHaveBeenCalledWith("/family/parents/p-1/permissions", { can_view_attendance: true }),
    );

    expect(screen.queryByRole("button", { name: "Huỷ liên kết" })).toBeNull();
    expect(screen.getByTestId("managed-by-parent-unlink-note")).toBeTruthy();
    expect(screen.getByTestId("managed-by-parent-note")).toBeTruthy();
  });

  it("từ 18 tuổi: không khoá, vẫn có nút huỷ liên kết", async () => {
    mockApi.get.mockResolvedValue(envelope([{ ...bo, managed_by_parent: false }]));
    renderList();
    await screen.findByRole("group", { name: "Quyền xem của Bố Hùng" });

    expect(toggle("Xem điểm số - Bố Hùng").disabled).toBe(false);
    expect(screen.getByRole("button", { name: "Huỷ liên kết" })).toBeTruthy();
    expect(screen.queryByTestId("managed-by-parent-note")).toBeNull();
  });
});
