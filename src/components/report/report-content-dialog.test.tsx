import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/errors";
import { renderWithQuery } from "@/test-utils/query-wrapper";

const create = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/services/report.service", () => ({ reportService: { create } }));
vi.mock("sonner", () => ({ toast }));

import { ReportContentDialog } from "./report-content-dialog";

function renderDialog(onOpenChange = vi.fn()) {
  renderWithQuery(
    <ReportContentDialog open onOpenChange={onOpenChange} targetType="course" targetId="course-1" targetLabel="React cơ bản" />
  );
  return onOpenChange;
}

beforeEach(() => {
  create.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

describe("ReportContentDialog", () => {
  it("hiện đủ lý do backend chấp nhận và khoá nút gửi tới khi chọn lý do", () => {
    renderDialog();
    for (const label of [
      "Nội dung không phù hợp",
      "Spam hoặc quảng cáo",
      "Vi phạm bản quyền",
      "Quấy rối hoặc xúc phạm",
      "Lý do khác",
    ]) {
      expect(screen.getByLabelText(label)).toBeTruthy();
    }
    expect((screen.getByRole("button", { name: "Gửi báo cáo" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("gửi đúng payload, báo thành công và đóng hộp thoại", async () => {
    create.mockResolvedValue({ id: "rp-1" });
    const onOpenChange = renderDialog();

    fireEvent.click(screen.getByLabelText("Spam hoặc quảng cáo"));
    fireEvent.change(screen.getByLabelText(/Mô tả thêm/), { target: { value: "  Quảng cáo khoá khác  " } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi báo cáo" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(create).toHaveBeenCalledWith({
      reported_type: "course",
      reported_id: "course-1",
      reason: "spam",
      description: "Quảng cáo khoá khác",
    });
    expect(toast.success).toHaveBeenCalledWith("Đã gửi báo cáo vi phạm");
  });

  it("bỏ trống mô tả thì không gửi field description", async () => {
    create.mockResolvedValue({ id: "rp-1" });
    renderDialog();
    fireEvent.click(screen.getByLabelText("Vi phạm bản quyền"));
    fireEvent.click(screen.getByRole("button", { name: "Gửi báo cáo" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).toMatchObject({ reason: "copyright", description: undefined });
  });

  it("ERR_REPORT_DUPLICATE: báo bằng câu tiếng Việt thân thiện và đóng hộp thoại", async () => {
    create.mockRejectedValue(new ApiError(400, "ERR_REPORT_DUPLICATE", "you have already reported this content"));
    const onOpenChange = renderDialog();

    fireEvent.click(screen.getByLabelText("Nội dung không phù hợp"));
    fireEvent.click(screen.getByRole("button", { name: "Gửi báo cáo" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toast.error.mock.calls[0][0]).toMatch(/Bạn đã báo cáo nội dung này rồi/);
    expect(toast.success).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("lỗi khác giữ hộp thoại mở để thử lại", async () => {
    create.mockRejectedValue(new ApiError(403, "FORBIDDEN", "forbidden"));
    const onOpenChange = renderDialog();

    fireEvent.click(screen.getByLabelText("Lý do khác"));
    fireEvent.click(screen.getByRole("button", { name: "Gửi báo cáo" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(onOpenChange).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Gửi báo cáo" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
