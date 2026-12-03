import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const createDirect = vi.hoisted(() => vi.fn());
const sendMessage = vi.hoisted(() => vi.fn());
const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/services/conversation.service", () => ({
  conversationService: { createDirect, sendMessage },
}));
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: toastError, info: vi.fn() } }));

import { ApiError, NetworkError } from "@/lib/errors";
import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";
import { AiActionCards } from "./ai-action-cards";

const messageAction: AiChatAction = {
  kind: "message_teacher",
  target_id: "teacher-1",
  label: "Nhắn cô Lan",
  text: "Chào cô, con em tuần này học thế nào ạ?",
};

function Harness({
  actions,
  onStatus,
}: {
  actions: AiChatAction[];
  onStatus: (i: number, s: ChatActionStatus) => boolean | void;
}) {
  return <AiActionCards actions={actions} onStatus={onStatus} />;
}

beforeEach(() => {
  createDirect.mockReset().mockResolvedValue({ id: "conv-1" });
  sendMessage.mockReset().mockResolvedValue({ id: "m1" });
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe("AiActionCards", () => {
  it("không gọi API nhắn tin khi chỉ hiển thị hoặc sửa nội dung; chỉ gửi sau khi bấm Xác nhận gửi", async () => {
    const onStatus = vi.fn();
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);

    const box = screen.getByLabelText("Nội dung tin nhắn: Nhắn cô Lan") as HTMLTextAreaElement;
    expect(box.value).toBe(messageAction.text);
    fireEvent.change(box, { target: { value: "  Chào cô, em muốn hỏi về bài tập.  " } });
    expect(createDirect).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    await waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(1));
    expect(createDirect).toHaveBeenCalledWith("teacher-1");
    expect(sendMessage).toHaveBeenCalledWith("conv-1", { content: "Chào cô, em muốn hỏi về bài tập." });
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(0, "sent"));
    // "Đang gửi" được ghi TRƯỚC khi gọi API, "đã gửi" sau khi API trả về.
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "sent"]);
    expect(onStatus.mock.invocationCallOrder[0]).toBeLessThan(createDirect.mock.invocationCallOrder[0]);
    expect(toastSuccess).toHaveBeenCalledWith("Đã gửi tin nhắn", expect.anything());
  });

  it("có recipient_user_id thì mở hội thoại với đúng tài khoản đó", async () => {
    render(<Harness actions={[{ ...messageAction, recipient_user_id: "user-77" }]} onStatus={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    await waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(1));
    expect(createDirect).toHaveBeenCalledWith("user-77");
  });

  it("Huỷ: không gửi gì, báo trạng thái đã huỷ", () => {
    const onStatus = vi.fn();
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }));
    expect(onStatus).toHaveBeenCalledWith(0, "dismissed");
    expect(createDirect).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("nội dung rỗng thì không gửi được", () => {
    render(<Harness actions={[{ ...messageAction, text: undefined }]} onStatus={vi.fn()} />);
    const confirm = screen.getByRole("button", { name: "Xác nhận gửi" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(createDirect).not.toHaveBeenCalled();
  });

  it("máy chủ từ chối dứt khoát (4xx): báo lỗi, trả thẻ về chờ để thử lại, không đánh dấu đã gửi", async () => {
    sendMessage.mockRejectedValueOnce(new ApiError(403, "ERR_CONVERSATION_BLOCKED", "Bạn không thể nhắn cho người này"));
    const onStatus = vi.fn();
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastError.mock.calls[0][0]).toBe("Không gửi được tin nhắn");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending", "pending"]);
    expect((screen.getByRole("button", { name: "Xác nhận gửi" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("không mở được hội thoại: chưa gửi gì nên trả về chờ", async () => {
    createDirect.mockRejectedValueOnce(new NetworkError());
    const onStatus = vi.fn();
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(0, "pending"));
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("mất mạng / hết giờ khi gửi: không rõ kết cục nên KHÔNG trả về chờ (không cho gửi lần hai)", async () => {
    sendMessage.mockRejectedValueOnce(new NetworkError());
    const onStatus = vi.fn();
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastError.mock.calls[0][0]).toBe("Chưa rõ tin nhắn đã gửi hay chưa");
    expect(onStatus.mock.calls.map((c) => c[1])).toEqual(["sending"]);
  });

  it("bấm đúp Xác nhận gửi chỉ gửi một lần", async () => {
    let release!: (v: { id: string }) => void;
    createDirect.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    render(<Harness actions={[messageAction]} onStatus={vi.fn()} />);
    const confirm = screen.getByRole("button", { name: "Xác nhận gửi" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    release({ id: "conv-1" });
    await waitFor(() => expect(sendMessage).toHaveBeenCalledTimes(1));
    expect(createDirect).toHaveBeenCalledTimes(1);
  });

  it("thẻ đã được giữ chỗ ở nơi khác (onStatus trả false): không gọi API", () => {
    const onStatus = vi.fn().mockReturnValue(false);
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    expect(onStatus).toHaveBeenCalledWith(0, "sending");
    expect(createDirect).not.toHaveBeenCalled();
  });

  it("tải lại trang giữa lúc gửi (trạng thái 'sending' đọc từ bộ nhớ): báo có thể đã gửi, có liên kết, không có nút gửi", () => {
    render(<AiActionCards actions={[messageAction]} statuses={["sending"]} onStatus={vi.fn()} />);
    expect(screen.getByText(/Có thể đã gửi — kiểm tra cuộc trò chuyện/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Mở tin nhắn để kiểm tra/ }).getAttribute("href")).toBe("/messages");
    expect(screen.queryByRole("button", { name: "Xác nhận gửi" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("nội dung AI soạn dài quá giới hạn thì bị cắt ngay từ đầu", () => {
    render(<Harness actions={[{ ...messageAction, text: "a".repeat(5000) }]} onStatus={vi.fn()} />);
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toHaveLength(2000);
  });

  it("thẻ đã gửi / đã huỷ không còn nút gửi (tải lại trang không gửi trùng)", () => {
    const { rerender } = render(<AiActionCards actions={[messageAction]} statuses={["sent"]} onStatus={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Xác nhận gửi" })).toBeNull();
    expect(screen.getByText(/Đã gửi tin nhắn/)).toBeTruthy();
    rerender(<AiActionCards actions={[messageAction]} statuses={["dismissed"]} onStatus={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Xác nhận gửi" })).toBeNull();
    expect(screen.getByText(/Đã huỷ đề xuất nhắn tin/)).toBeTruthy();
  });

  it("open_course / open_lesson chỉ là liên kết điều hướng, không gọi API", () => {
    render(
      <AiActionCards
        actions={[
          { kind: "open_course", target_id: "c1", label: "Mở khoá Python cơ bản", href: "/courses/python-co-ban" },
          { kind: "open_lesson", target_id: "l1", label: "", href: "/learn/python-co-ban/l1" },
        ]}
        onStatus={vi.fn()}
      />
    );
    expect(screen.getByRole("link", { name: "Mở khoá Python cơ bản" }).getAttribute("href")).toBe("/courses/python-co-ban");
    expect(screen.getByRole("link", { name: "Mở bài học" }).getAttribute("href")).toBe("/learn/python-co-ban/l1");
    expect(createDirect).not.toHaveBeenCalled();
  });
});
