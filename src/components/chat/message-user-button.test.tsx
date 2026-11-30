import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDirectChatInFlight } from "@/hooks/use-start-direct-chat";
import { MessageUserButton } from "./message-user-button";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  mutateAsync: vi.fn(),
  isPending: false,
  variables: undefined as string | undefined,
  options: undefined as { forbiddenMessage?: string } | undefined,
  directory: undefined as unknown,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/hooks/queries/use-conversations", () => ({
  useCreateDirectConversation: (options?: { forbiddenMessage?: string }) => {
    mocks.options = options;
    return { mutateAsync: mocks.mutateAsync, isPending: mocks.isPending, variables: mocks.variables };
  },
}));
vi.mock("@/hooks/queries/use-teacher-messaging-contacts", () => ({
  BASE_TEACHER_CONTACTS_PARAMS: { limit: 500 },
  useTeacherMessagingContacts: () => ({ data: mocks.directory }),
}));

const contact = (id: string, over: Record<string, unknown> = {}) => ({
  user_id: id,
  kind: "student",
  name: id,
  user_name: id,
  is_online: false,
  is_blocked: false,
  contexts: [],
  children: [],
  ...over,
});
const directory = (contacts: unknown[], total = contacts.length) => ({ contacts, total, filters: { courses: [], classes: [] } });

beforeEach(() => {
  resetDirectChatInFlight();
  mocks.push.mockReset();
  mocks.mutateAsync.mockReset();
  mocks.mutateAsync.mockResolvedValue({ id: "conv-9" });
  mocks.isPending = false;
  mocks.variables = undefined;
  mocks.options = undefined;
  mocks.directory = undefined;
});

describe("MessageUserButton", () => {
  it("icon: có aria-label và tooltip theo tên người nhận", () => {
    render(<MessageUserButton userId="u1" name="Nguyễn Văn An" />);
    const btn = screen.getByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" });
    expect(btn.getAttribute("title")).toBe("Nhắn tin cho Nguyễn Văn An");
  });

  it("button: hiện chữ 'Nhắn tin' (hoặc nhãn tuỳ chọn)", () => {
    const { rerender } = render(<MessageUserButton userId="u1" name="An" variant="button" />);
    expect(screen.getByRole("button", { name: "Nhắn tin cho An" }).textContent).toContain("Nhắn tin");
    rerender(<MessageUserButton userId="u1" name="Bình" variant="button" label="Nhắn phụ huynh" />);
    expect(screen.getByRole("button", { name: "Nhắn tin cho Bình" }).textContent).toContain("Nhắn phụ huynh");
  });

  it("bấm: tạo hội thoại với đúng user_id rồi chuyển tới /messages?conversation=<id>", async () => {
    render(<MessageUserButton userId="u1" name="An" />);
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho An" }));
    expect(mocks.mutateAsync).toHaveBeenCalledWith("u1");
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/messages?conversation=conv-9"));
  });

  it("hai nút ở hai dòng: bấm nhanh cả hai chỉ tạo một hội thoại và vô hiệu nút còn lại", async () => {
    let resolve: (v: { id: string }) => void = () => undefined;
    mocks.mutateAsync.mockReturnValue(new Promise((r) => (resolve = r)));
    render(
      <>
        <MessageUserButton userId="u1" name="An" />
        <MessageUserButton userId="u2" name="Bình" />
      </>
    );
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho An" }));
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho Bình" }));
    expect(mocks.mutateAsync).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: "Nhắn tin cho Bình" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => resolve({ id: "conv-1" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledTimes(1));
    expect((screen.getByRole("button", { name: "Nhắn tin cho Bình" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("lỗi: mở khoá lại để bấm lần nữa", async () => {
    mocks.mutateAsync.mockRejectedValueOnce(new Error("403"));
    render(<MessageUserButton userId="u1" name="An" />);
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho An" }));
    await waitFor(() =>
      expect((screen.getByRole("button", { name: "Nhắn tin cho An" }) as HTMLButtonElement).disabled).toBe(false)
    );
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("403: dùng câu từ chối dành cho giáo viên (hook hiện toast), mặc định và ghi đè được", () => {
    const { rerender } = render(<MessageUserButton userId="u1" name="An" />);
    expect(mocks.options?.forbiddenMessage).toBe("Không thể nhắn: người này không còn trong lớp hoặc khoá bạn dạy.");
    rerender(<MessageUserButton userId="u1" name="An" forbiddenMessage="Khác" />);
    expect(mocks.options?.forbiddenMessage).toBe("Khác");
  });
});

describe("MessageUserButton — danh bạ nhắn tin của giáo viên", () => {
  it("danh bạ đã tải mà không có người này (vd. lớp cá nhân không gắn khoá): không vẽ nút", () => {
    mocks.directory = directory([contact("u2")]);
    const { container } = render(<MessageUserButton userId="u1" name="An" />);
    expect(container.firstChild).toBeNull();
  });

  it("có trong danh bạ: nút hoạt động", () => {
    mocks.directory = directory([contact("u1")]);
    render(<MessageUserButton userId="u1" name="An" />);
    expect((screen.getByRole("button", { name: "Nhắn tin cho An" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("đã chặn: nút vô hiệu kèm tooltip, bấm không tạo hội thoại", () => {
    mocks.directory = directory([contact("u1", { is_blocked: true })]);
    render(<MessageUserButton userId="u1" name="An" />);
    const btn = screen.getByRole("button", { name: "Nhắn tin cho An" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("title")).toBe("Không thể nhắn vì một trong hai bên đã chặn");
    fireEvent.click(btn);
    expect(mocks.mutateAsync).not.toHaveBeenCalled();
  });

  it("danh bạ bị cắt ở giới hạn (total > số dòng): chưa kết luận, vẫn hiện nút", () => {
    mocks.directory = directory([contact("u2")], 800);
    render(<MessageUserButton userId="u1" name="An" />);
    expect(screen.getByRole("button", { name: "Nhắn tin cho An" })).toBeTruthy();
  });
});
