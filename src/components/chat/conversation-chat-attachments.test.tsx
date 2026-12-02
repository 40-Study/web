/**
 * Ô soạn có tệp đính kèm: chọn tệp là tải lên ngay (có tiến độ), Gửi chỉ mở khi đã tải xong, tin gửi kèm upload_id;
 * lỗi hạn mức/tải quá nhanh hiện câu tiếng Việt trên chính tệp; tệp sai loại bị chặn trước khi gọi server.
 */
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { BusinessApiError } from "@/services/business-request";
import { renderWithQuery } from "@/test-utils/query-wrapper";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/hooks/use-conversation-socket", () => ({
  useConversationSocket: () => ({ status: "open" }),
}));

import { conversationService, type Message, type MessageUpload } from "@/services/conversation.service";
import { ConversationChat } from "./conversation-chat";

const sent = (attachments: Message["attachments"]): Message => ({
  id: "m-new",
  conversation_id: "c1",
  sender_id: "me",
  sender_name: "Tôi",
  type: "IMAGE",
  status: "SENT",
  is_edited: false,
  is_pinned: false,
  attachments,
  created_at: "2026-12-02T10:00:00Z",
});

const upload = (id: string, name: string): MessageUpload => ({
  upload_id: id,
  file_name: name,
  mime_type: "image/png",
  file_size: 4,
  created_at: "2026-12-02T10:00:00Z",
});

function pick(files: File[]) {
  const input = screen.getByTestId("chat-attachment-input") as HTMLInputElement;
  fireEvent.change(input, { target: { files } });
}

const png = (name = "anh.png") => new File([new Uint8Array([1, 2, 3, 4])], name, { type: "image/png" });

describe("ConversationChat — tệp đính kèm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.spyOn(conversationService, "markAsRead").mockResolvedValue({});
    vi.spyOn(conversationService, "getMessages").mockResolvedValue({ messages: [], total_count: 0 });
  });

  it("chọn ảnh: hiện tiến độ, Gửi khoá khi đang tải, xong thì gửi tin chỉ có tệp kèm upload_id", async () => {
    let finish!: (u: MessageUpload) => void;
    let report!: (p: number) => void;
    vi.spyOn(conversationService, "uploadAttachment").mockImplementation((_f, onProgress) => {
      report = onProgress!;
      return new Promise((resolve) => (finish = resolve));
    });
    const send = vi
      .spyOn(conversationService, "sendMessage")
      .mockResolvedValue(
        sent([{ id: "a1", file_name: "anh.png", file_url: "https://minio/anh.png", mime_type: "image/png" }])
      );
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png()]);
    const bar = await screen.findByRole("progressbar", { name: "Đang tải anh.png" });
    act(() => report(40));
    expect(bar.getAttribute("aria-valuenow")).toBe("40");
    const sendBtn = screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(true);

    await act(async () => finish(upload("up-1", "anh.png")));
    await waitFor(() => expect(sendBtn.disabled).toBe(false));
    fireEvent.click(sendBtn);

    await waitFor(() => expect(send).toHaveBeenCalledWith("c1", { content: undefined, attachments: ["up-1"] }));
    // Gửi xong: tệp rời ô soạn, tin mới hiện ảnh từ signed URL.
    await waitFor(() => expect(screen.queryByRole("list", { name: "Tệp đính kèm" })).toBeNull());
    expect((screen.getByRole("img", { name: "anh.png" }) as HTMLImageElement).src).toBe("https://minio/anh.png");
  });

  it("chữ + tệp đi chung một tin", async () => {
    vi.spyOn(conversationService, "uploadAttachment").mockResolvedValue(upload("up-2", "anh.png"));
    const send = vi.spyOn(conversationService, "sendMessage").mockResolvedValue(sent([]));
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png()]);
    await screen.findByText("anh.png");
    fireEvent.change(screen.getByLabelText("Nhập tin nhắn"), { target: { value: "xem ảnh này" } });
    await waitFor(() => expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Gửi tin nhắn" }));
    await waitFor(() => expect(send).toHaveBeenCalledWith("c1", { content: "xem ảnh này", attachments: ["up-2"] }));
  });

  it("tải quá nhanh / hết hạn mức: câu tiếng Việt hiện trên tệp, tệp lỗi không được gửi", async () => {
    vi.spyOn(conversationService, "uploadAttachment")
      .mockRejectedValueOnce(new BusinessApiError(429, "ATTACHMENT_RATE_LIMITED", "x", undefined, 30))
      .mockRejectedValueOnce(
        new BusinessApiError(429, "ATTACHMENT_QUOTA_EXCEEDED", "x", undefined, undefined, { reason: "daily_bytes" })
      );
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png("a.png"), png("b.png")]);
    expect(await screen.findByText("Bạn tải tệp lên quá nhanh. Vui lòng thử lại sau 30 giây.")).toBeTruthy();
    expect(await screen.findByText(/hết dung lượng tải tệp trong 24 giờ/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Gỡ a.png" }));
    expect(screen.queryByText(/quá nhanh/)).toBeNull();
  });

  it("tệp sai loại bị chặn ngay, không gọi server", async () => {
    const up = vi.spyOn(conversationService, "uploadAttachment");
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([new File(["<svg/>"], "x.svg", { type: "image/svg+xml" })]);
    expect(up).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/x\.svg: Loại tệp không được hỗ trợ/));
  });

  it("gửi lỗi vì tệp đã hết hạn: câu riêng cho tệp, tệp vẫn ở ô soạn", async () => {
    vi.spyOn(conversationService, "uploadAttachment").mockResolvedValue(upload("up-3", "anh.png"));
    vi.spyOn(conversationService, "sendMessage").mockRejectedValue(
      new BusinessApiError(404, "ATTACHMENT_NOT_FOUND", "Không tìm thấy tệp đính kèm.")
    );
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png()]);
    await screen.findByText("anh.png");
    await waitFor(() => expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Gửi tin nhắn" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/hết hạn/)));
    expect(screen.getByRole("list", { name: "Tệp đính kèm" })).toBeTruthy();
  });

  it("Enter hai lần nhanh khi đang gửi: chỉ gửi một lần (không 409 tệp đã gửi)", async () => {
    vi.spyOn(conversationService, "uploadAttachment").mockResolvedValue(upload("up-4", "anh.png"));
    const send = vi.spyOn(conversationService, "sendMessage").mockReturnValue(new Promise(() => {}));
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png()]);
    const input = screen.getByLabelText("Nhập tin nhắn");
    await waitFor(() => expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("gửi xong chỉ gỡ tệp đã gửi; tệp chọn thêm lúc đang gửi vẫn ở lại", async () => {
    vi.spyOn(conversationService, "uploadAttachment")
      .mockResolvedValueOnce(upload("up-a", "a.png"))
      .mockResolvedValueOnce(upload("up-b", "b.png"));
    let resolveSend!: (m: Message) => void;
    vi.spyOn(conversationService, "sendMessage").mockReturnValue(new Promise((r) => (resolveSend = r)));
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png("a.png")]);
    await waitFor(() => expect((screen.getByRole("button", { name: "Gửi tin nhắn" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Gửi tin nhắn" }));
    pick([png("b.png")]);
    await screen.findByText("b.png");

    await act(async () => resolveSend(sent([])));
    await waitFor(() => expect(screen.queryByText("a.png")).toBeNull());
    expect(screen.getByText("b.png")).toBeTruthy();
  });

  it("gỡ tệp đang tải thì huỷ request; gỡ tệp đã tải xong thì gọi DELETE để trả chỗ trong hạn mức", async () => {
    let signal: AbortSignal | undefined;
    vi.spyOn(conversationService, "uploadAttachment")
      .mockImplementationOnce((_f, _p, s) => {
        signal = s;
        return new Promise(() => {});
      })
      .mockResolvedValueOnce(upload("up-done", "xong.png"));
    const del = vi.spyOn(conversationService, "deleteUpload").mockResolvedValue({});
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    pick([png("dang-tai.png")]);
    await screen.findByRole("progressbar", { name: "Đang tải dang-tai.png" });
    fireEvent.click(screen.getByRole("button", { name: "Gỡ dang-tai.png" }));
    expect(signal?.aborted).toBe(true);
    expect(del).not.toHaveBeenCalled();
    expect(screen.queryByText("dang-tai.png")).toBeNull();

    pick([png("xong.png")]);
    await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Gỡ xong.png" }));
    expect(del).toHaveBeenCalledWith("up-done");
    expect(screen.queryByText("xong.png")).toBeNull();
  });

  it("Enter khi bộ gõ đang ghép chữ (IME) không gửi; Enter sau khi ghép xong mới gửi", async () => {
    const send = vi.spyOn(conversationService, "sendMessage").mockResolvedValue(sent([]));
    renderWithQuery(<ConversationChat conversationId="c1" currentUserId="me" />);
    await screen.findByText(/Chưa có tin nhắn nào/);

    const input = screen.getByLabelText("Nhập tin nhắn") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "xin chào" } });
    // Gửi xoá ô nhập ngay (đồng bộ), nên ô nhập còn nguyên chữ nghĩa là Enter không bị coi là gửi.
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(input.value).toBe("xin chào");
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(input.value).toBe("xin chào");
    await act(async () => {});
    expect(send).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  });
});
