import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MessageUserButton } from "./message-user-button";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  mutate: vi.fn(),
  isPending: false,
  variables: undefined as string | undefined,
  options: undefined as { forbiddenMessage?: string } | undefined,
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/hooks/queries/use-conversations", () => ({
  useCreateDirectConversation: (options?: { forbiddenMessage?: string }) => {
    mocks.options = options;
    return { mutate: mocks.mutate, isPending: mocks.isPending, variables: mocks.variables };
  },
}));

beforeEach(() => {
  mocks.push.mockReset();
  mocks.mutate.mockReset();
  mocks.isPending = false;
  mocks.variables = undefined;
  mocks.options = undefined;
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

  it("bấm: tạo hội thoại với đúng user_id rồi chuyển tới /messages?conversation=<id>", () => {
    mocks.mutate.mockImplementation((_id: string, opts: { onSuccess: (c: { id: string }) => void }) =>
      opts.onSuccess({ id: "conv-9" })
    );
    render(<MessageUserButton userId="u1" name="An" />);
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho An" }));
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(mocks.mutate.mock.calls[0][0]).toBe("u1");
    expect(mocks.push).toHaveBeenCalledWith("/messages?conversation=conv-9");
  });

  it("đang tạo: nút bị vô hiệu để không bấm lặp", () => {
    mocks.isPending = true;
    mocks.variables = "u1";
    render(<MessageUserButton userId="u1" name="An" />);
    const btn = screen.getByRole("button", { name: "Nhắn tin cho An" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("403: dùng câu từ chối dành cho giáo viên (hook hiện toast), mặc định và ghi đè được", () => {
    const { rerender } = render(<MessageUserButton userId="u1" name="An" />);
    expect(mocks.options?.forbiddenMessage).toBe("Không thể nhắn: người này không còn trong lớp hoặc khoá bạn dạy.");
    rerender(<MessageUserButton userId="u1" name="An" forbiddenMessage="Khác" />);
    expect(mocks.options?.forbiddenMessage).toBe("Khác");
  });
});
