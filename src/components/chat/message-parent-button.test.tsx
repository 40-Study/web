import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MessageParentButton } from "./message-parent-button";

const mocks = vi.hoisted(() => ({ contacts: [] as unknown[], loaded: true, isError: false }));

vi.mock("@/hooks/queries/use-teacher-messaging-contacts", () => ({
  BASE_TEACHER_CONTACTS_PARAMS: { limit: 500 },
  useTeacherMessagingContacts: () => ({
    data: mocks.loaded ? { contacts: mocks.contacts } : undefined,
    isError: mocks.isError,
  }),
}));
vi.mock("./message-user-button", () => ({
  MessageUserButton: ({ userId, label, forbiddenMessage }: { userId: string; label?: string; forbiddenMessage?: string }) => (
    <button type="button" data-user-id={userId} data-forbidden={forbiddenMessage}>{label}</button>
  ),
}));

const parent = (id: string, name: string, childIds: string[], over: Record<string, unknown> = {}) => ({
  user_id: id,
  kind: "parent",
  name,
  user_name: id,
  is_online: false,
  is_blocked: false,
  contexts: [],
  children: childIds.map((c) => ({ user_id: c, name: c })),
  ...over,
});

beforeEach(() => {
  mocks.contacts = [];
  mocks.loaded = true;
  mocks.isError = false;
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

  it("phụ huynh dùng câu từ chối riêng của phụ huynh", () => {
    mocks.contacts = [parent("p1", "Bình", ["s1"])];
    render(<MessageParentButton studentUserId="s1" />);
    expect(screen.getByRole("button", { name: "Nhắn phụ huynh" }).getAttribute("data-forbidden")).toBe(
      "Không thể nhắn: phụ huynh đã tắt quyền liên hệ giáo viên hoặc liên kết không còn hiệu lực."
    );
  });

  it("học viên đồng thời là phụ huynh (một dòng kind=student có children) vẫn là phụ huynh của con", () => {
    mocks.contacts = [parent("s6", "Lan", ["s1"], { kind: "student" })];
    render(<MessageParentButton studentUserId="s1" />);
    expect(screen.getByRole("button", { name: "Nhắn phụ huynh" }).getAttribute("data-user-id")).toBe("s6");
  });

  it("dòng gộp cùng một phụ huynh khác: hiện menu chọn cả hai", () => {
    mocks.contacts = [parent("s6", "Lan", ["s1"], { kind: "student" }), parent("p1", "Bình", ["s1"])];
    render(<MessageParentButton studentUserId="s1" />);
    fireEvent.click(screen.getByRole("button", { name: /Nhắn phụ huynh/ }));
    expect(screen.getByRole("button", { name: "Lan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bình" })).toBeTruthy();
  });

  it("loại phụ huynh đã chặn; chỉ còn người bị chặn thì ẩn nút", () => {
    mocks.contacts = [parent("p1", "Bình", ["s1"], { is_blocked: true }), parent("p2", "Tâm", ["s1"])];
    const { rerender } = render(<MessageParentButton studentUserId="s1" />);
    expect(screen.getByRole("button", { name: "Nhắn phụ huynh" }).getAttribute("data-user-id")).toBe("p2");
    mocks.contacts = [parent("p1", "Bình", ["s1"], { is_blocked: true })];
    rerender(<MessageParentButton studentUserId="s1" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("lỗi tải danh bạ: nút vô hiệu có thông báo, không ẩn lặng lẽ; đang tải thì chưa vẽ gì", () => {
    mocks.loaded = false;
    const { container, rerender } = render(<MessageParentButton studentUserId="s1" />);
    expect(container.firstChild).toBeNull();
    mocks.isError = true;
    rerender(<MessageParentButton studentUserId="s1" />);
    const btn = screen.getByRole("button", { name: /Nhắn phụ huynh/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute("title")).toBe("Không tải được danh bạ phụ huynh");
  });

  it("không còn aria-haspopup=menu trên nút mở danh sách", () => {
    mocks.contacts = [parent("p1", "Bình", ["s1"]), parent("p2", "Tâm", ["s1"])];
    render(<MessageParentButton studentUserId="s1" />);
    expect(screen.getByRole("button", { name: /Nhắn phụ huynh/ }).getAttribute("aria-haspopup")).not.toBe("menu");
  });
});
