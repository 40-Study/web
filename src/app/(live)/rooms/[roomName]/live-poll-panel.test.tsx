import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getResults = vi.fn();
vi.mock("@/services/live-poll.service", () => ({ livePollService: { getResults: (...a: unknown[]) => getResults(...a) } }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { LivePollPanel } from "./live-poll-panel";
import type { LivePoll } from "@/services/live-poll.service";

const poll = (over: Partial<LivePoll> = {}): LivePoll => ({
  id: "p1",
  session_id: "s1",
  question: "2 + 2 = ?",
  options: ["3", "4", "5"],
  kind: "choice",
  status: "open",
  revealed: false,
  results_visible: false,
  created_at: "2026-12-08T10:00:00Z",
  results: { counts: [1, 3, 0], voter_count: 4, eligible_count: 10 },
  ...over,
});

function setup(polls: LivePoll[] = []) {
  const actions = {
    create: vi.fn().mockResolvedValue(true),
    close: vi.fn(),
    reveal: vi.fn(),
    setCorrect: vi.fn(),
  };
  render(<LivePollPanel sessionId="s1" polls={polls} actions={actions} onClose={vi.fn()} />);
  return actions;
}

beforeEach(() => {
  getResults.mockReset();
});

describe("LivePollPanel", () => {
  it("một cú bấm tạo 'Kiểm tra mức hiểu bài'", () => {
    const actions = setup();
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra mức hiểu bài" }));
    expect(actions.create).toHaveBeenCalledWith({ kind: "understanding" });
    expect(screen.getByText("Chưa có câu hỏi nào trong buổi này.")).toBeTruthy();
  });

  it("câu hỏi tự nhập: chỉ đăng khi có câu hỏi và ít nhất hai lựa chọn, bỏ lựa chọn trống", async () => {
    const actions = setup();
    const submit = screen.getByRole("button", { name: "Đăng câu hỏi" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Câu hỏi"), { target: { value: "  Thủ đô Việt Nam?  " } });
    fireEvent.change(screen.getByLabelText("Lựa chọn 1"), { target: { value: "Hà Nội" } });
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Thêm lựa chọn" }));
    fireEvent.change(screen.getByLabelText("Lựa chọn 3"), { target: { value: "Huế" } });
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    await waitFor(() => expect(actions.create).toHaveBeenCalledWith({ kind: "choice", question: "Thủ đô Việt Nam?", options: ["Hà Nội", "Huế"] }));
    await waitFor(() => expect((screen.getByLabelText("Câu hỏi") as HTMLInputElement).value).toBe(""));
  });

  it("tối đa 6 lựa chọn", () => {
    setup();
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole("button", { name: "Thêm lựa chọn" }));
    expect(screen.getAllByLabelText(/^Lựa chọn \d$/)).toHaveLength(6);
    expect((screen.getByRole("button", { name: "Thêm lựa chọn" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("câu đang mở: biểu đồ có số phiếu, phần trăm và 'đã trả lời / tổng'", () => {
    setup([poll()]);
    const bars = screen.getAllByTestId("poll-bar").map((b) => b.textContent);
    expect(bars[1]).toContain("3 · 75%");
    expect(screen.getByTestId("poll-voter-count").textContent).toContain("4/10 học sinh đã trả lời");
  });

  it("công bố, đóng và đánh dấu đáp án đúng gọi đúng thao tác", () => {
    const actions = setup([poll()]);
    fireEvent.click(screen.getByRole("button", { name: "Công bố cho lớp" }));
    expect(actions.reveal).toHaveBeenCalledWith("p1");
    fireEvent.click(screen.getByRole("button", { name: "Đóng câu hỏi" }));
    expect(actions.close).toHaveBeenCalledWith("p1");
    fireEvent.click(within(screen.getByRole("group", { name: "Đánh dấu đáp án đúng" })).getByRole("button", { name: "B" }));
    expect(actions.setCorrect).toHaveBeenCalledWith("p1", 1);
  });

  it("đáp án đã đánh dấu bấm lại thì bỏ; tỷ lệ đúng hiện; câu đã đóng không còn nút đóng/công bố", () => {
    const actions = setup([poll({ status: "closed", results: { counts: [1, 3, 0], voter_count: 4, eligible_count: 10, correct_option: 1 } })]);
    expect(screen.getByTestId("poll-voter-count").textContent).toContain("Tỷ lệ đúng 75%");
    expect(screen.queryByRole("button", { name: "Đóng câu hỏi" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Công bố cho lớp" })).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: "Đánh dấu đáp án đúng" })).getByRole("button", { name: "B" }));
    expect(actions.setCorrect).toHaveBeenCalledWith("p1", null);
  });

  it("'Ai chọn gì' tải danh sách người chọn từ máy chủ", async () => {
    getResults.mockResolvedValue({ results: { voters: [{ user_id: "u1", user_name: "Nguyễn An", option_index: 1 }] } });
    setup([poll()]);
    fireEvent.click(screen.getByRole("button", { name: "Ai chọn gì" }));
    const list = await screen.findByTestId("poll-voters");
    expect(list.textContent).toContain("Nguyễn An");
    expect(list.textContent).toContain("4");
    expect(getResults).toHaveBeenCalledWith("s1", "p1");
  });

  it("'Ai chọn gì' tự tải lại khi số liệu đổi trong lúc câu còn mở, và không ghi đè bằng phản hồi cũ", async () => {
    getResults.mockResolvedValueOnce({ results: { voters: [{ user_id: "u1", user_name: "Nguyễn An", option_index: 1 }] } });
    const actions = { create: vi.fn(), close: vi.fn(), reveal: vi.fn(), setCorrect: vi.fn() };
    const { rerender } = render(<LivePollPanel sessionId="s1" polls={[poll()]} actions={actions} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Ai chọn gì" }));
    await screen.findByText("Nguyễn An");
    getResults.mockResolvedValueOnce({
      results: {
        voters: [
          { user_id: "u1", user_name: "Nguyễn An", option_index: 1 },
          { user_id: "u2", user_name: "Trần Bình", option_index: 0 },
        ],
      },
    });
    rerender(<LivePollPanel sessionId="s1" polls={[poll({ results: { counts: [2, 3, 0], voter_count: 5, eligible_count: 10 } })]} actions={actions} onClose={vi.fn()} />);
    await screen.findByText("Trần Bình");
    expect(getResults).toHaveBeenCalledTimes(2);
    // Đóng danh sách rồi số liệu đổi tiếp: không tải thêm.
    fireEvent.click(screen.getByRole("button", { name: "Ai chọn gì" }));
    rerender(<LivePollPanel sessionId="s1" polls={[poll({ results: { counts: [3, 3, 0], voter_count: 6, eligible_count: 10 } })]} actions={actions} onClose={vi.fn()} />);
    expect(getResults).toHaveBeenCalledTimes(2);
  });

  it("nút đáp án đúng A-F đủ lớn để chạm (>= 44px)", () => {
    setup([poll()]);
    for (const b of within(screen.getByRole("group", { name: "Đánh dấu đáp án đúng" })).getAllByRole("button")) {
      expect(b.className).toContain("h-11");
    }
  });

  it("câu mới nhất ở trên cùng", () => {
    setup([poll({ id: "old", question: "Câu cũ" }), poll({ id: "new", question: "Câu mới" })]);
    expect(screen.getAllByTestId("poll-card")[0].textContent).toContain("Câu mới");
  });
});
