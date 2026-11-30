import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "@/lib/errors";
import { resetDirectChatInFlight } from "@/hooks/use-start-direct-chat";
import { MessageUserButton } from "./message-user-button";

const mocks = vi.hoisted(() => ({ push: vi.fn(), toastError: vi.fn(), createDirect: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: vi.fn() } }));
vi.mock("@/services/teacher-contacts.service", () => ({
  teacherContactsService: { getContacts: vi.fn(() => new Promise(() => undefined)) },
}));
vi.mock("@/services/conversation.service", () => ({
  conversationService: { createDirect: mocks.createDirect },
}));

function renderButton() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MessageUserButton userId="u1" name="An" />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  resetDirectChatInFlight();
  mocks.push.mockReset();
  mocks.toastError.mockReset();
  mocks.createDirect.mockReset();
});

describe("MessageUserButton với hook thật", () => {
  it("403 hiện toast dành cho giáo viên và không chuyển trang", async () => {
    mocks.createDirect.mockRejectedValue(new ForbiddenError("backend nói gì đó"));
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho An" }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Không thể nhắn: người này không còn trong lớp hoặc khoá bạn dạy.")
    );
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("thành công: gọi API với đúng user_id rồi push tới hội thoại", async () => {
    mocks.createDirect.mockResolvedValue({ id: "conv-3" });
    renderButton();
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho An" }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/messages?conversation=conv-3"));
    expect(mocks.createDirect).toHaveBeenCalledWith("u1");
  });
});
