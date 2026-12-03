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

import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";
import { AiActionCards } from "./ai-action-cards";

const messageAction: AiChatAction = {
  kind: "message_teacher",
  target_id: "teacher-1",
  label: "Nhắn cô Lan",
  text: "Chào cô, con em tuần này học thế nào ạ?",
};

function Harness({ actions, onStatus }: { actions: AiChatAction[]; onStatus: (i: number, s: ChatActionStatus) => void }) {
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

  it("gửi lỗi: báo toast lỗi, giữ thẻ để thử lại, không đánh dấu đã gửi", async () => {
    sendMessage.mockRejectedValueOnce(new Error("boom"));
    const onStatus = vi.fn();
    render(<Harness actions={[messageAction]} onStatus={onStatus} />);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gửi" }));
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(toastError.mock.calls[0][0]).toBe("Không gửi được tin nhắn");
    expect(onStatus).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Xác nhận gửi" }) as HTMLButtonElement).disabled).toBe(false);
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
