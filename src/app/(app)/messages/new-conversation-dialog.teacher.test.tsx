/** Hộp "Tin nhắn mới" cho giáo viên (plan 261130-teacher-new-conversation, phase 02). */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TeacherContactDTO, TeacherContactsResponse } from "@/services/teacher-contacts.service";
import { NewConversationDialog } from "./new-conversation-dialog";

const mocks = vi.hoisted(() => ({
  contacts: { data: undefined, isLoading: false, isError: false, refetch: vi.fn() } as {
    data: unknown;
    isLoading: boolean;
    isError: boolean;
    refetch: () => void;
  },
  conversations: [] as unknown[],
  mutate: vi.fn(),
  isPending: false,
  variables: undefined as string | undefined,
  forbiddenMessage: undefined as string | undefined,
}));

vi.mock("@/hooks/queries/use-teacher-messaging-contacts", () => ({
  BASE_TEACHER_CONTACTS_PARAMS: { limit: 500 },
  TEACHER_CONTACTS_LIMIT: 500,
  useTeacherMessagingContacts: () => mocks.contacts,
}));
vi.mock("@/hooks/queries/use-conversations", () => ({
  useConversations: () => ({ data: { conversations: mocks.conversations } }),
  useCreateDirectConversation: (o?: { forbiddenMessage?: string }) => {
    mocks.forbiddenMessage = o?.forbiddenMessage;
    return { mutate: mocks.mutate, isPending: mocks.isPending, variables: mocks.variables };
  },
}));

const student = (id: string, name: string, class_name: string, over: Partial<TeacherContactDTO> = {}): TeacherContactDTO => ({
  user_id: id,
  kind: "student",
  name,
  user_name: `${id}.nv`,
  contexts: [{ course_id: "c1", course_name: "Python cơ bản", class_id: "k1", class_name, completed: false }],
  children: [],
  ...over,
});

const RESPONSE: TeacherContactsResponse = {
  contacts: [
    student("s1", "Nguyễn Văn An", "10A1"),
    student("s2", "Lê Minh Bảo", "10A1"),
    student("s3", "Phạm Chi", "10A1"),
    { user_id: "p1", kind: "parent", name: "Trần Thị Bình", contexts: [], children: [{ user_id: "s1", name: "Nguyễn Văn An" }] },
  ],
  total: 4,
  filters: {
    courses: [{ id: "c1", name: "Python cơ bản" }],
    classes: [{ id: "k1", name: "10A1", course_id: "c1" }],
  },
};

const dm = (id: string, otherId: string, over: Record<string, unknown> = {}) => ({
  id,
  type: "DIRECT",
  participants: [{ user_id: "me" }, { user_id: otherId }],
  ...over,
});

function renderDialog() {
  const onCreated = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <NewConversationDialog audience="teacher" currentUserId="me" open onOpenChange={onOpenChange} onCreated={onCreated} />
  );
  return { onCreated, onOpenChange };
}

beforeEach(() => {
  mocks.contacts = { data: RESPONSE, isLoading: false, isError: false, refetch: vi.fn() };
  mocks.conversations = [];
  mocks.mutate.mockReset();
  mocks.isPending = false;
  mocks.variables = undefined;
  mocks.forbiddenMessage = undefined;
});

describe("NewConversationDialog — giáo viên", () => {
  it("hiện hai tab kèm số lượng và danh sách học viên gom nhóm", () => {
    renderDialog();
    expect(screen.getByRole("tab", { name: "Học viên (3)" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Phụ huynh (1)" })).toBeTruthy();
    expect(screen.getByText("Python cơ bản · Lớp 10A1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nhắn tin cho Trần Thị Bình" })).toBeNull();
  });

  it("chuyển sang tab Phụ huynh: dòng phụ nêu tên con, không còn bộ lọc khoá/lớp", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("tab", { name: "Phụ huynh (1)" }));
    expect(screen.getByText("Phụ huynh của Nguyễn Văn An")).toBeTruthy();
    expect(screen.queryByLabelText("Lọc theo khoá")).toBeNull();
  });

  it("bấm một liên hệ chưa có hội thoại: tạo hội thoại với đúng user_id, rồi báo created và đóng hộp", () => {
    mocks.mutate.mockImplementation((_id: string, o: { onSuccess: (c: { id: string }) => void }) => o.onSuccess({ id: "conv-new" }));
    const { onCreated, onOpenChange } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho Lê Minh Bảo" }));
    expect(mocks.mutate.mock.calls[0][0]).toBe("s2");
    expect(onCreated).toHaveBeenCalledWith("conv-new");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("đã có hội thoại: hiện nhãn và mở hội thoại cũ, không gọi tạo mới", () => {
    mocks.conversations = [dm("conv-old", "s1")];
    const { onCreated } = renderDialog();
    expect(screen.getByText("Đã có hội thoại")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" }));
    expect(onCreated).toHaveBeenCalledWith("conv-old");
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("đã chặn: dòng bị vô hiệu, có nhãn và tooltip, bấm không làm gì", () => {
    mocks.conversations = [dm("conv-blocked", "s3", { is_blocked: true })];
    renderDialog();
    const row = screen.getByRole("button", { name: "Nhắn tin cho Phạm Chi" }) as HTMLButtonElement;
    expect(row.disabled).toBe(true);
    expect(screen.getByText("Đã chặn")).toBeTruthy();
    expect(row.closest("li")?.getAttribute("title")).toBe("Không thể nhắn vì một trong hai bên đã chặn");
    fireEvent.click(row);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("tìm không phân biệt dấu; không khớp thì báo rỗng và 'Xoá bộ lọc' trả danh sách", async () => {
    renderDialog();
    const search = screen.getByLabelText("Tìm liên hệ");
    fireEvent.change(search, { target: { value: "minh bao" } });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" })).toBeNull());
    expect(screen.getByRole("button", { name: "Nhắn tin cho Lê Minh Bảo" })).toBeTruthy();

    fireEvent.change(search, { target: { value: "Hùng" } });
    await screen.findByText("Không tìm thấy “Hùng”.");
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    await screen.findByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" });
  });

  it("chưa có học viên: câu hướng dẫn kèm link Quản lý lớp", () => {
    mocks.contacts = { ...mocks.contacts, data: { ...RESPONSE, contacts: [], total: 0 } };
    renderDialog();
    expect(screen.getByText("Bạn chưa có học viên nào trong khoá hoặc lớp đang dạy.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Quản lý lớp" }).getAttribute("href")).toBe("/teacher/classes");
  });

  it("tab phụ huynh rỗng: câu riêng của tab", () => {
    mocks.contacts = { ...mocks.contacts, data: { ...RESPONSE, contacts: RESPONSE.contacts.slice(0, 3) } };
    renderDialog();
    fireEvent.click(screen.getByRole("tab", { name: "Phụ huynh (0)" }));
    expect(screen.getByText("Chưa có phụ huynh nào liên kết và cho phép giáo viên liên hệ.")).toBeTruthy();
  });

  it("đang tải: skeleton; lỗi: thông báo và nút Thử lại gọi refetch", () => {
    mocks.contacts = { ...mocks.contacts, data: undefined, isLoading: true };
    const { unmount } = render(
      <NewConversationDialog audience="teacher" currentUserId="me" open onOpenChange={vi.fn()} onCreated={vi.fn()} />
    );
    expect(screen.getByRole("status", { name: "Đang tải danh bạ" })).toBeTruthy();
    unmount();

    mocks.contacts = { ...mocks.contacts, data: undefined, isLoading: false, isError: true };
    render(<NewConversationDialog audience="teacher" currentUserId="me" open onOpenChange={vi.fn()} onCreated={vi.fn()} />);
    expect(screen.getByText("Không tải được danh bạ.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(mocks.contacts.refetch).toHaveBeenCalled();
  });

  it("đang tạo: dòng đang bấm vô hiệu, các dòng khác cũng vô hiệu; 403 dùng câu của giáo viên", () => {
    mocks.isPending = true;
    mocks.variables = "s2";
    renderDialog();
    expect((screen.getByRole("button", { name: "Nhắn tin cho Lê Minh Bảo" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" }) as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.forbiddenMessage).toBe("Không thể nhắn: người này không còn trong lớp hoặc khoá bạn dạy.");
  });

  it("bị từ chối: dòng rung (animate-shake) rồi trở về bình thường", async () => {
    mocks.mutate.mockImplementation((_id: string, o: { onError: () => void }) => o.onError());
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Nhắn tin cho Lê Minh Bảo" }));
    const row = screen.getByRole("button", { name: "Nhắn tin cho Lê Minh Bảo" });
    expect(row.className).toContain("animate-shake");
    await waitFor(() => expect(row.className).not.toContain("animate-shake"));
  });

  it("có link 'Danh bạ học viên' tới /teacher/students", () => {
    renderDialog();
    expect(screen.getByRole("link", { name: /Danh bạ học viên/ }).getAttribute("href")).toBe("/teacher/students");
  });

  it("refetch nền lỗi mà còn dữ liệu cũ: giữ danh sách và báo dữ liệu cũ", () => {
    mocks.contacts = { ...mocks.contacts, isError: true };
    renderDialog();
    expect(screen.getByRole("button", { name: "Nhắn tin cho Nguyễn Văn An" })).toBeTruthy();
    expect(screen.queryByText("Không tải được danh bạ.")).toBeNull();
    expect(screen.getByRole("button", { name: /Thử lại/ })).toBeTruthy();
  });
});
