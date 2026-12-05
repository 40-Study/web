/** Trang Tin nhắn với vai TEACHER: có nút "Tin nhắn mới" và nhãn vai trò lấy từ danh bạ đã cache. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  role: "TEACHER",
  getContacts: vi.fn(),
  replace: vi.fn(),
  dialogAudience: [] as string[],
}));

const CONTACTS = {
  contacts: [
    {
      user_id: "s1",
      kind: "student",
      name: "Nguyễn Văn An",
      user_name: "an",
      is_online: false,
      is_blocked: false,
      contexts: [{ course_id: "c", course_name: "Python cơ bản", class_id: "k", class_name: "10A1", completed: false }],
      children: [],
    },
    {
      // Vừa là học viên trong lớp của giáo viên, vừa là phụ huynh của một học viên khác (backend gộp một dòng kind=student).
      user_id: "s3",
      kind: "student",
      name: "Vũ Thị Lan",
      user_name: "lan",
      is_online: false,
      is_blocked: false,
      contexts: [{ course_id: "c", course_name: "Python cơ bản", class_id: "k", class_name: "10A1", completed: false }],
      children: [{ user_id: "s9", name: "Đỗ Minh Quân" }],
    },
  ],
  total: 2,
  filters: { courses: [], classes: [] },
};

/** QueryClient thật đã có sẵn danh bạ trong cache — đúng tình huống đổi vai: query tắt vẫn trả dữ liệu cũ. */
function renderPage({ seed }: { seed: boolean }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (seed) client.setQueryData(["teacher-contacts", { limit: 500 }], CONTACTS);
  return render(
    <QueryClientProvider client={client}>
      <MessagesPage />
    </QueryClientProvider>
  );
}

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: () => ({ user: { id: "me" }, activeRole: mocks.role }),
}));
vi.mock("@/hooks/queries/use-conversations", () => ({
  useConversations: () => ({
    data: {
      conversations: [
        {
          id: "c1",
          type: "DIRECT",
          unread_count: 0,
          last_message: null,
          last_message_at: null,
          participants: [
            { user_id: "me", user_name: "gv" },
            { user_id: "s1", user_name: "an", full_name: "Nguyễn Văn An", is_online: false },
          ],
        },
        {
          id: "c3",
          type: "DIRECT",
          unread_count: 0,
          last_message: null,
          last_message_at: null,
          participants: [
            { user_id: "me", user_name: "gv" },
            { user_id: "s3", user_name: "lan", full_name: "Vũ Thị Lan", is_online: false },
          ],
        },
        {
          id: "c2",
          type: "DIRECT",
          unread_count: 0,
          last_message: null,
          last_message_at: null,
          participants: [
            { user_id: "me", user_name: "gv" },
            { user_id: "adm", user_name: "admin", full_name: "Quản trị", is_online: false },
          ],
        },
      ],
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/services/teacher-contacts.service", () => ({
  teacherContactsService: { getContacts: mocks.getContacts },
}));
vi.mock("@/components/chat/conversation-chat", () => ({ ConversationChat: () => null }));
vi.mock("./new-conversation-dialog", () => ({
  NewConversationDialog: ({
    audience,
    open,
    onCreated,
  }: {
    audience: string;
    open: boolean;
    onCreated: (id: string) => void;
  }) => {
    mocks.dialogAudience.push(audience);
    return open ? (
      <div role="dialog">
        Hộp {audience}
        <button type="button" onClick={() => onCreated("conv-77")}>mở hội thoại</button>
      </div>
    ) : null;
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));

import MessagesPage from "./page";

beforeEach(() => {
  mocks.role = "TEACHER";
  mocks.getContacts.mockReset();
  mocks.getContacts.mockResolvedValue(CONTACTS);
  mocks.replace.mockReset();
  mocks.dialogAudience = [];
});

describe("Trang Tin nhắn — khung trang", () => {
  it("giáo viên: không gian làm việc tràn khung, cao hết vùng nội dung, không thẻ hẹp ở giữa", () => {
    mocks.role = "TEACHER";
    renderPage({ seed: true });
    const root = screen.getByTestId("messages-page");
    expect(root.className).toContain("h-app-main");
    expect(root.className).not.toContain("container");
    expect(root.className).not.toContain("max-w-6xl");
    // Danh sách và hội thoại nằm trong cùng một mặt phẳng sát mép, không bọc trong thẻ có viền bo góc.
    const list = screen.getByTestId("conversation-list-panel");
    expect(list.parentElement?.className).toContain("flex-1");
    expect(list.parentElement?.className).not.toContain("rounded-2xl");
  });

  it("học viên giữ thẻ trong khung trang", () => {
    mocks.role = "STUDENT";
    renderPage({ seed: false });
    const root = screen.getByTestId("messages-page");
    expect(root.className).toContain("container");
    expect(root.className).toContain("max-w-6xl");
    expect(screen.getByTestId("conversation-list-panel").parentElement?.className).toContain("rounded-2xl");
  });
});

describe("Trang Tin nhắn — giáo viên", () => {
  it("giáo viên thấy 'Tin nhắn mới' và nút mở hộp với audience teacher", () => {
    renderPage({ seed: true });
    fireEvent.click(screen.getByRole("button", { name: /Tin nhắn mới/ }));
    expect(screen.getByRole("dialog").textContent).toContain("Hộp teacher");
  });

  it("nhãn vai trò hiện ở DM có trong danh bạ, DM ngoài danh bạ (admin) để nguyên", () => {
    renderPage({ seed: true });
    expect(screen.getByText("Học viên · 10A1")).toBeTruthy();
    const adminRow = screen.getByText("Quản trị").closest("button");
    expect(adminRow?.textContent).not.toContain("Học viên");
  });

  it("người vừa là học viên vừa là phụ huynh: cả hai vai hiện đủ trên dòng riêng, không bị cắt chung với tin nhắn", () => {
    renderPage({ seed: true });
    const label = screen.getByText("Học viên · 10A1 · Phụ huynh của Đỗ Minh Quân");
    expect(label.getAttribute("title")).toBe("Học viên · 10A1 · Phụ huynh của Đỗ Minh Quân");
    expect(label.className).not.toContain("truncate");
  });

  it("đổi sang vai học viên với danh bạ giáo viên còn trong cache: không gọi API và không rò nhãn vai trò", () => {
    mocks.role = "STUDENT";
    renderPage({ seed: true });
    expect(mocks.getContacts).not.toHaveBeenCalled();
    expect(screen.queryByText(/Học viên · 10A1/)).toBeNull();
  });

  it("vai khác (ví dụ ADMIN) không có nút 'Tin nhắn mới' và không gọi danh bạ", () => {
    mocks.role = "ADMIN";
    renderPage({ seed: false });
    expect(screen.queryByRole("button", { name: /Tin nhắn mới/ })).toBeNull();
    expect(mocks.getContacts).not.toHaveBeenCalled();
  });

  it("mở hội thoại từ hộp thì đưa ?conversation= lên URL (tải lại vẫn giữ hội thoại)", () => {
    renderPage({ seed: true });
    fireEvent.click(screen.getByRole("button", { name: /Tin nhắn mới/ }));
    fireEvent.click(screen.getByRole("button", { name: "mở hội thoại" }));
    expect(mocks.replace).toHaveBeenCalledWith("/messages?conversation=conv-77");
  });
});
