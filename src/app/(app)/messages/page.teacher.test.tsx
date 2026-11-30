/** Trang Tin nhắn với vai TEACHER: có nút "Tin nhắn mới" và nhãn vai trò lấy từ danh bạ đã cache. */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  role: "TEACHER",
  contactsEnabled: [] as boolean[],
  dialogAudience: [] as string[],
}));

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
vi.mock("@/hooks/queries/use-teacher-messaging-contacts", () => ({
  BASE_TEACHER_CONTACTS_PARAMS: { limit: 500 },
  useTeacherMessagingContacts: (_p: unknown, enabled: boolean) => {
    mocks.contactsEnabled.push(enabled);
    return {
      data: enabled
        ? {
            contacts: [
              {
                user_id: "s1",
                kind: "student",
                name: "Nguyễn Văn An",
                contexts: [{ course_id: "c", course_name: "Python cơ bản", class_id: "k", class_name: "10A1", completed: false }],
                children: [],
              },
            ],
          }
        : undefined,
    };
  },
}));
vi.mock("@/components/chat/conversation-chat", () => ({ ConversationChat: () => null }));
vi.mock("./new-conversation-dialog", () => ({
  NewConversationDialog: ({ audience, open }: { audience: string; open: boolean }) => {
    mocks.dialogAudience.push(audience);
    return open ? <div role="dialog">Hộp {audience}</div> : null;
  },
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("") }));

import MessagesPage from "./page";

beforeEach(() => {
  mocks.role = "TEACHER";
  mocks.contactsEnabled = [];
  mocks.dialogAudience = [];
});

describe("Trang Tin nhắn — giáo viên", () => {
  it("giáo viên thấy 'Tin nhắn mới' và nút mở hộp với audience teacher", () => {
    render(<MessagesPage />);
    fireEvent.click(screen.getByRole("button", { name: /Tin nhắn mới/ }));
    expect(screen.getByRole("dialog").textContent).toBe("Hộp teacher");
  });

  it("danh bạ chỉ được bật cho vai TEACHER", () => {
    render(<MessagesPage />);
    expect(mocks.contactsEnabled.every(Boolean)).toBe(true);
  });

  it("nhãn vai trò hiện ở DM có trong danh bạ, DM ngoài danh bạ (admin) để nguyên", () => {
    render(<MessagesPage />);
    expect(screen.getByText(/^Học viên · 10A1 ·/)).toBeTruthy();
    const adminRow = screen.getByText("Quản trị").closest("button");
    expect(adminRow?.textContent).not.toContain("Học viên");
  });

  it("vai học viên: không bật danh bạ giáo viên và không có nhãn vai trò", () => {
    mocks.role = "STUDENT";
    render(<MessagesPage />);
    expect(mocks.contactsEnabled.every((e) => e === false)).toBe(true);
    expect(screen.queryByText(/Học viên · 10A1/)).toBeNull();
  });

  it("vai khác (ví dụ ADMIN) không có nút 'Tin nhắn mới'", () => {
    mocks.role = "ADMIN";
    render(<MessagesPage />);
    expect(screen.queryByRole("button", { name: /Tin nhắn mới/ })).toBeNull();
  });
});
