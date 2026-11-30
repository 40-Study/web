import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MessageParentButton } from "./message-parent-button";

const mocks = vi.hoisted(() => ({ contacts: [] as unknown[] }));

vi.mock("@/hooks/queries/use-teacher-messaging-contacts", () => ({
  BASE_TEACHER_CONTACTS_PARAMS: { limit: 500 },
  useTeacherMessagingContacts: () => ({ data: { contacts: mocks.contacts } }),
}));
vi.mock("./message-user-button", () => ({
  MessageUserButton: ({ userId, label }: { userId: string; label?: string }) => (
    <button type="button" data-user-id={userId}>{label}</button>
  ),
}));

const parent = (id: string, name: string, childIds: string[]) => ({
  user_id: id,
  kind: "parent",
  name,
  contexts: [],
  children: childIds.map((c) => ({ user_id: c, name: c })),
});

beforeEach(() => {
  mocks.contacts = [];
});

describe("MessageParentButton", () => {
  it("không có phụ huynh liên hệ được của học viên này thì ẩn", () => {
    mocks.contacts = [parent("p9", "Khác", ["s9"])];
    const { container } = render(<MessageParentButton studentUserId="s1" />);
    expect(container.firstChild).toBeNull();
  });

  it("một phụ huynh: nhắn thẳng, không menu", () => {
    mocks.contacts = [parent("p1", "Bình", ["s1"]), parent("p9", "Khác", ["s9"])];
    render(<MessageParentButton studentUserId="s1" />);
    const btn = screen.getByRole("button", { name: "Nhắn phụ huynh" });
    expect(btn.getAttribute("data-user-id")).toBe("p1");
  });

  it("nhiều phụ huynh: mở menu liệt kê từng người", () => {
    mocks.contacts = [parent("p1", "Bình", ["s1"]), parent("p2", "Tâm", ["s1", "s2"])];
    render(<MessageParentButton studentUserId="s1" />);
    expect(screen.queryByRole("button", { name: "Bình" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Nhắn phụ huynh/ }));
    expect(screen.getByRole("button", { name: "Bình" }).getAttribute("data-user-id")).toBe("p1");
    expect(screen.getByRole("button", { name: "Tâm" }).getAttribute("data-user-id")).toBe("p2");
  });
});
