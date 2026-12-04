/**
 * L4: trang Tin nhắn trên điện thoại (< md). Trước đây danh sách (w-80) và khung chat xếp cạnh nhau
 * trong một hàng ở 390px nên khung chat bị bóp còn ~70px. Quy ước mới:
 * - chưa chọn hội thoại: chỉ hiện danh sách;
 * - đã chọn: chỉ hiện khung chat + nút quay lại;
 * - từ md trở lên: luôn hai cột như cũ.
 *
 * jsdom không chạy CSS (vitest `css: false`) nên test kiểm class Tailwind quyết định hiển thị:
 * `hidden` (ẩn dưới md) đi kèm `md:flex` (hiện lại từ md).
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/stores/auth.store", () => ({
  useAuthStore: () => ({ user: { id: "u1" }, activeRole: "STUDENT" }),
}));
vi.mock("@/hooks/queries/use-conversations", () => ({
  useConversations: () => ({
    data: {
      conversations: [
        {
          id: "c1",
          type: "DIRECT",
          name: null,
          unread_count: 0,
          last_message: null,
          last_message_at: null,
          participants: [
            { user_id: "u1", user_name: "Tôi" },
            { user_id: "u2", user_name: "Cô Lan", is_online: false },
          ],
        },
        {
          id: "c2",
          type: "GROUP",
          name: "Nhóm QA",
          unread_count: 0,
          last_message: null,
          last_message_at: null,
          participants: [
            { user_id: "u1", user_name: "Tôi" },
            { user_id: "u3", user_name: "Bạn Nam", is_online: true },
          ],
        },
        {
          id: "c3",
          type: "DIRECT",
          name: null,
          unread_count: 0,
          last_message: null,
          last_message_at: null,
          participants: [
            { user_id: "u1", user_name: "Tôi" },
            { user_id: "u4", user_name: "Cô Hoa", is_online: true },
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
vi.mock("@/components/chat/conversation-chat", () => ({
  ConversationChat: ({ conversationId }: { conversationId: string }) => (
    <div data-testid="chat-body">chat {conversationId}</div>
  ),
}));
vi.mock("./new-conversation-dialog", () => ({ NewConversationDialog: () => null }));

// Mô phỏng router của Next: `routerQuery` là query mà router báo (khi điều hướng phía client nó đổi TRƯỚC khi
// `window.location` đổi). null = chưa có router điều hướng, đọc từ URL trình duyệt như lúc tải thẳng trang.
const routerState = vi.hoisted(() => ({ query: null as string | null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () =>
    new URLSearchParams(routerState.query ?? (typeof window === "undefined" ? "" : window.location.search)),
}));

// eslint-disable-next-line import/first
import MessagesPage from "./page";

vi.mock("@/hooks/queries/use-teacher-messaging-contacts", () => ({
  BASE_TEACHER_CONTACTS_PARAMS: { limit: 500 },
  useTeacherMessagingContacts: () => ({ data: undefined }),
}));

const hiddenBelowMd = (el: HTMLElement) => el.classList.contains("hidden") && el.classList.contains("md:flex");

describe("Trang Tin nhắn — bố cục điện thoại", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/messages");
  });
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("chưa chọn hội thoại: danh sách hiện, khung chat ẩn dưới md", () => {
    render(<MessagesPage />);
    expect(hiddenBelowMd(screen.getByTestId("conversation-list-panel"))).toBe(false);
    expect(hiddenBelowMd(screen.getByTestId("conversation-chat-panel"))).toBe(true);
    expect(screen.queryByRole("button", { name: /Quay lại danh sách/ })).toBeNull();
  });

  it("đã chọn hội thoại: danh sách ẩn dưới md, khung chat hiện kèm nút quay lại chỉ có ở điện thoại", () => {
    render(<MessagesPage />);
    fireEvent.click(screen.getByText("Cô Lan"));

    expect(hiddenBelowMd(screen.getByTestId("conversation-list-panel"))).toBe(true);
    expect(hiddenBelowMd(screen.getByTestId("conversation-chat-panel"))).toBe(false);
    expect(screen.getByTestId("chat-body").textContent).toBe("chat c1");
    const back = screen.getByRole("button", { name: /Quay lại danh sách/ });
    expect(back.classList.contains("md:hidden")).toBe(true);
  });

  it("nút quay lại trả về danh sách và bỏ ?conversation khỏi URL để tải lại không mở lại khung chat", () => {
    window.history.replaceState(null, "", "/messages?conversation=c1");
    render(<MessagesPage />);
    // deep-link: mở thẳng hội thoại, không phải bấm vào danh sách
    expect(screen.getByTestId("chat-body").textContent).toBe("chat c1");
    expect(hiddenBelowMd(screen.getByTestId("conversation-list-panel"))).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /Quay lại danh sách/ }));

    expect(hiddenBelowMd(screen.getByTestId("conversation-list-panel"))).toBe(false);
    expect(hiddenBelowMd(screen.getByTestId("conversation-chat-panel"))).toBe(true);
    expect(screen.queryByTestId("chat-body")).toBeNull();
    expect(window.location.search).toBe("");
  });
});

// L5-3, L5-4
describe("Trang Tin nhắn — deep-link và chiều cao", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/messages");
  });
  afterEach(() => {
    window.history.replaceState(null, "", "/");
    routerState.query = null;
  });

  it("điều hướng phía client (router.push): query của router mở khung chat dù window.location còn là URL cũ", () => {
    // Đúng tình huống bấm "Nhắn giảng viên": trang mount khi window.location chưa có ?conversation=.
    routerState.query = "conversation=c1";
    render(<MessagesPage />);
    expect(window.location.search).toBe("");
    expect(screen.getByTestId("chat-body").textContent).toBe("chat c1");
    expect(hiddenBelowMd(screen.getByTestId("conversation-list-panel"))).toBe(true);
  });

  it("đang ở /messages rồi query đổi sang ?conversation=<id> thì mở hội thoại đó", () => {
    routerState.query = "";
    const { rerender } = render(<MessagesPage />);
    expect(screen.queryByTestId("chat-body")).toBeNull();
    routerState.query = "conversation=c1";
    rerender(<MessagesPage />);
    expect(screen.getByTestId("chat-body").textContent).toBe("chat c1");
  });

  it("deep-link ?conversation=<id>: LẦN RENDER ĐẦU đã là khung chat (không nháy danh sách)", () => {
    window.history.replaceState(null, "", "/messages?conversation=c1");
    // renderToString không chạy effect: chỉ thấy khung chat nếu trạng thái được quyết định ngay khi render.
    const html = renderToString(<MessagesPage />);
    expect(html).toContain('data-testid="chat-body"');
    expect(html).toMatch(/data-testid="conversation-list-panel"[^>]*class="[^"]*\bhidden md:flex\b/);
  });

  it("không có ?conversation: render đầu hiện danh sách như cũ", () => {
    const html = renderToString(<MessagesPage />);
    expect(html).not.toContain('data-testid="chat-body"');
  });

  it("chiều cao khung: lấp đầy vùng nội dung của khung ứng dụng, không dùng chiều cao pixel cố định", () => {
    const { container } = render(<MessagesPage />);
    const card = screen.getByTestId("conversation-list-panel").parentElement as HTMLElement;
    const cls = card.className;
    expect(container.contains(card)).toBe(true);
    // Khung ứng dụng đã trừ header và thanh tab dưới qua --app-main-h; trang chỉ lấp phần còn lại.
    expect(card.parentElement?.className).toContain("h-app-main");
    expect(cls).toContain("flex-1");
    expect(cls).toContain("min-h-0");
    expect(cls).not.toMatch(/h-\[calc\(100d?vh/);
  });

  it("S5-13: chấm trực tuyến chỉ có ở hội thoại 1-1, không có ở nhóm dù một thành viên đang online", () => {
    render(<MessagesPage />);
    const row = (name: string) => screen.getByText(name).closest("button") as HTMLElement;
    expect(row("Cô Hoa").querySelector(".bg-green-500")).not.toBeNull();
    expect(row("Nhóm QA").querySelector(".bg-green-500")).toBeNull();
  });
});
