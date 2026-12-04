import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const review = vi.hoisted(() => vi.fn());

vi.mock("@/services/absence-request.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/absence-request.service")>()),
  absenceRequestService: { review },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { ApiError, NetworkError } from "@/lib/errors";
import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";
import { AiActionCards } from "./ai-action-cards";

const approve: AiChatAction = {
  kind: "approve_absence_request",
  target_id: "req-1",
  label: "Duyệt đơn xin nghỉ của An (buổi 2026-12-03)",
  text: "Đồng ý, em nghỉ khoẻ nhé.",
};

function renderCards(actions: AiChatAction[], onStatus: (i: number, s: ChatActionStatus) => boolean | void, statuses?: ChatActionStatus[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AiActionCards actions={actions} statuses={statuses} onStatus={onStatus} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  review.mockReset().mockResolvedValue({ id: "req-1", session_id: "s1", student_id: "st1", status: "approved" });
});

describe("AbsenceDecisionCard", () => {
  it("không gọi API khi chỉ hiển thị; chỉ duyệt sau khi bấm Xác nhận duyệt, kèm ghi chú đã sửa", async () => {
    const onStatus = vi.fn();
    renderCards([approve], onStatus);
    const box = screen.getByLabelText(/Ghi chú gửi kèm/) as HTMLTextAreaElement;
    expect(box.value).toBe(approve.text);
    fireEvent.change(box, { target: { value: "  Cô đồng ý.  " } });
    expect(review).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận duyệt" }));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(0, "sent"));
    expect(review).toHaveBeenCalledTimes(1);
    expect(review).toHaveBeenCalledWith("req-1", "approve", "  Cô đồng ý.  ");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "sent"]);
  });

  it("từ chối dùng quyết định reject (kèm lý do)", async () => {
    renderCards([{ ...approve, kind: "reject_absence_request", text: "Trùng giờ kiểm tra" }], vi.fn());
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận từ chối" }));
    await waitFor(() => expect(review).toHaveBeenCalledWith("req-1", "reject", "Trùng giờ kiểm tra"));
  });

  it("từ chối thiếu lý do: báo lỗi, không gọi API, không đổi trạng thái thẻ", () => {
    const onStatus = vi.fn();
    renderCards([{ ...approve, kind: "reject_absence_request", text: undefined }], onStatus);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận từ chối" }));
    expect(screen.getByRole("alert").textContent).toMatch(/nhập lý do từ chối/);
    expect(review).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
  });

  it("Huỷ: không gọi API", () => {
    const onStatus = vi.fn();
    renderCards([approve], onStatus);
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));
    expect(onStatus).toHaveBeenCalledWith(0, "dismissed");
    expect(review).not.toHaveBeenCalled();
  });

  it("máy chủ từ chối dứt khoát (4xx): trả thẻ về chờ để thử lại", async () => {
    review.mockRejectedValue(new ApiError(409, "ERR_ABSENCE_REQUEST_NOT_PENDING", "Đơn đã được xử lý"));
    const onStatus = vi.fn();
    renderCards([approve], onStatus);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận duyệt" }));
    await waitFor(() => expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "pending"]));
  });

  it("mất mạng: không rõ kết cục nên KHÔNG trả về chờ (không cho xử lý lần hai)", async () => {
    review.mockRejectedValue(new NetworkError());
    const onStatus = vi.fn();
    renderCards([approve], onStatus);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận duyệt" }));
    await waitFor(() => expect(review).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Xác nhận duyệt" })).toBeTruthy());
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending"]);
  });

  it("bấm đúp chỉ xử lý một lần; thẻ đã giữ chỗ ở nơi khác thì không gọi API", async () => {
    review.mockReturnValue(new Promise(() => {}));
    renderCards([approve], vi.fn());
    const button = screen.getByRole("button", { name: "Xác nhận duyệt" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(review).toHaveBeenCalledTimes(1));
    expect(review).toHaveBeenCalledTimes(1);

    review.mockReset();
    const { unmount } = renderCards([{ ...approve, target_id: "req-2" }], vi.fn(() => false));
    fireEvent.click(screen.getAllByRole("button", { name: "Xác nhận duyệt" }).at(-1)!);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(review).not.toHaveBeenCalled();
    unmount();
  });

  it("tải lại giữa lúc xử lý ('sending' từ bộ nhớ) và thẻ đã xong không còn nút xác nhận", () => {
    const { rerender } = renderCards([approve], vi.fn(), ["sending"]);
    expect(screen.getByText(/Có thể đã duyệt/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xác nhận duyệt" })).toBeNull();
    expect(screen.getByRole("link", { name: /Mở trang đơn xin nghỉ/ }).getAttribute("href")).toBe("/teacher/absence-requests");
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AiActionCards actions={[approve]} statuses={["sent"]} onStatus={vi.fn()} />
      </QueryClientProvider>
    );
    expect(screen.getByText(/Đã duyệt đơn/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xác nhận duyệt" })).toBeNull();
  });

  it("message_student dùng thẻ soạn tin và open_class / open_grading chỉ là liên kết", () => {
    renderCards(
      [
        { kind: "message_student", target_id: "st1", label: "Gửi tin nhắn cho học sinh An", text: "Em nhớ nộp bài nhé.", recipient_user_id: "st1" },
        { kind: "open_class", target_id: "c1", label: "Mở lớp Toán 8A", href: "/teacher/classes/c1" },
        { kind: "open_grading", target_id: "a1", label: "Chấm bài: Bài 1", href: "/teacher/assignments/a1/submissions" },
      ],
      vi.fn()
    );
    expect(screen.getByRole("button", { name: "Xác nhận gửi" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở lớp Toán 8A" }).getAttribute("href")).toBe("/teacher/classes/c1");
    expect(screen.getByRole("link", { name: "Chấm bài: Bài 1" }).getAttribute("href")).toBe("/teacher/assignments/a1/submissions");
  });
});
