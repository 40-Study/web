import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buildToolItems, type ToolItemInput } from "./room-tool-items";
import { RoomToolRail } from "./room-tool-rail";

function input(over: Partial<ToolItemInput> = {}): ToolItemInput {
  const noop = vi.fn();
  return {
    isHost: false,
    hasAssistant: true,
    sideTab: null,
    toggleSideTab: noop,
    showWhiteboard: false,
    toggleWhiteboard: noop,
    showSandbox: false,
    toggleSandbox: noop,
    showExercises: false,
    toggleExercises: noop,
    showAssignmentList: false,
    toggleAssignmentList: noop,
    pendingAssignmentCount: 0,
    showTimer: false,
    toggleTimer: noop,
    showRandom: false,
    toggleRandom: noop,
    sharedBoardActive: false,
    openSharedBoard: noop,
    ...over,
  };
}

const visibleIds = (items: ReturnType<typeof buildToolItems>) => items.filter((i) => i.show).map((i) => i.id);

describe("buildToolItems", () => {
  it("học sinh: có bảng vẽ, chat, hỏi AI, code, bài của tôi, ghi chú; không có công cụ của giáo viên", () => {
    expect(visibleIds(buildToolItems(input()))).toEqual(["whiteboard", "chat", "aiQa", "sandbox", "myAssignments", "sharedBoard"]);
  });

  it("giáo viên: thêm trợ giảng, giao bài, bấm giờ, quay tên và bỏ 'bài của tôi'", () => {
    expect(visibleIds(buildToolItems(input({ isHost: true })))).toEqual([
      "whiteboard",
      "chat",
      "aiQa",
      "classPulse",
      "quickPoll",
      "assistant",
      "sandbox",
      "exercises",
      "timer",
      "random",
      "sharedBoard",
    ]);
  });

  it("Nhịp lớp: người điều hành (kể cả đồng giảng viên) thấy, học sinh không; huy hiệu là số tay đang giơ", () => {
    const pulse = (over: Partial<ToolItemInput>) => buildToolItems(input(over)).find((i) => i.id === "classPulse")!;
    expect(pulse({}).show).toBe(false);
    expect(pulse({ isManager: true }).show).toBe(true);
    expect(pulse({ isManager: true }).badge).toBeUndefined();
    expect(pulse({ isManager: true, handRaisedCount: 3 }).badge).toBe(3);
    expect(pulse({ isManager: true, sideTab: "pulse" }).active).toBe(true);
  });

  it("Câu hỏi nhanh: chỉ người điều hành thấy; huy hiệu là số câu đang mở", () => {
    const poll = (over: Partial<ToolItemInput>) => buildToolItems(input(over)).find((i) => i.id === "quickPoll")!;
    expect(poll({}).show).toBe(false);
    expect(poll({ isManager: true }).show).toBe(true);
    expect(poll({ isManager: true }).badge).toBeUndefined();
    expect(poll({ isManager: true, openPollCount: 2 }).badge).toBe(2);
    expect(poll({ isManager: true, sideTab: "poll" }).active).toBe(true);
  });

  it("chưa xác định được giáo viên của buổi thì không hiện trợ giảng AI", () => {
    expect(visibleIds(buildToolItems(input({ isHost: true, hasAssistant: false })))).not.toContain("assistant");
  });

  it("mọi công cụ có nhãn ngắn và tên đầy đủ", () => {
    for (const item of buildToolItems(input({ isHost: true }))) {
      expect(item.label.length).toBeGreaterThan(0);
      expect(item.label.length).toBeLessThanOrEqual(12);
      expect(item.title.length).toBeGreaterThanOrEqual(item.label.length);
    }
  });

  it("chỉ một tab ngăn bên được coi là đang mở", () => {
    const items = buildToolItems(input({ sideTab: "chat" }));
    expect(items.filter((i) => i.active).map((i) => i.id)).toEqual(["chat"]);
  });

  it("huy hiệu chat hiện số tin chưa đọc và ẩn khi không có", () => {
    const badge = (over: Partial<ToolItemInput>) => buildToolItems(input(over)).find((i) => i.id === "chat")?.badge;
    expect(badge({})).toBeUndefined();
    expect(badge({ chatUnreadCount: 0 })).toBeUndefined();
    expect(badge({ chatUnreadCount: 3 })).toBe(3);
  });

  it("huy hiệu 'bài của tôi' chỉ hiện khi còn bài chưa nộp", () => {
    const find = (n: number) => buildToolItems(input({ pendingAssignmentCount: n })).find((i) => i.id === "myAssignments");
    expect(find(0)?.badge).toBeUndefined();
    expect(find(3)?.badge).toBe(3);
  });
});

describe("RoomToolRail", () => {
  it("nút có nhãn hiển thị, tên truy cập và trạng thái aria-pressed", () => {
    render(<RoomToolRail items={buildToolItems(input({ sideTab: "chat", showWhiteboard: true }))} />);
    const rail = screen.getByRole("navigation", { name: "Công cụ lớp học" });
    const chat = within(rail).getByRole("button", { name: "Chat lớp học" });
    expect(chat.getAttribute("aria-pressed")).toBe("true");
    expect(within(chat).getByText("Chat")).toBeTruthy();
    expect(within(rail).getByRole("button", { name: "Bảng vẽ" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(rail).getByRole("button", { name: "Hỏi AI về bài giảng" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("bấm nút gọi đúng hành động", () => {
    const toggleSideTab = vi.fn();
    render(<RoomToolRail items={buildToolItems(input({ toggleSideTab }))} />);
    fireEvent.click(screen.getByRole("button", { name: "Hỏi AI về bài giảng" }));
    expect(toggleSideTab).toHaveBeenCalledWith("ai");
  });

  it("hiện huy hiệu và nội dung thêm (ghi hình) sau đường phân cách", () => {
    render(
      <RoomToolRail items={buildToolItems(input({ pendingAssignmentCount: 2 }))}>
        <button type="button">Ghi hình</button>
      </RoomToolRail>
    );
    expect(within(screen.getByRole("button", { name: "Bài tập của tôi" })).getByText("2")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ghi hình" })).toBeTruthy();
  });
});
