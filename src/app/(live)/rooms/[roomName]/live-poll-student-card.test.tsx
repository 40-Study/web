import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LivePollStudentCard } from "./live-poll-student-card";
import type { LivePoll } from "@/services/live-poll.service";

const poll = (over: Partial<LivePoll> = {}): LivePoll => ({
  id: "p1",
  session_id: "s1",
  question: "Các em đã hiểu chưa?",
  options: ["Hiểu rồi", "Hơi mơ hồ", "Chưa hiểu"],
  kind: "understanding",
  status: "open",
  revealed: false,
  results_visible: false,
  created_at: "2026-12-08T10:00:00Z",
  ...over,
});

describe("LivePollStudentCard", () => {
  it("không hiện khi không có câu hỏi nào đang mở", () => {
    const { container } = render(<LivePollStudentCard polls={[poll({ status: "closed", results_visible: true })]} votingId={null} onVote={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });

  it("câu đang mở: bấm một lựa chọn gửi chỉ số, không có số liệu của lớp", () => {
    const onVote = vi.fn();
    render(<LivePollStudentCard polls={[poll()]} votingId={null} onVote={onVote} />);
    expect(screen.queryByTestId("poll-bars")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hơi mơ hồ" }));
    expect(onVote).toHaveBeenCalledWith("p1", 1);
    expect(screen.getByRole("status").textContent).toContain("Chọn một đáp án.");
  });

  it("đã chọn: báo 'Đã chọn', đánh dấu nút và cho đổi tới khi đóng", () => {
    const onVote = vi.fn();
    render(<LivePollStudentCard polls={[poll({ my_option: 0 })]} votingId={null} onVote={onVote} />);
    expect(screen.getByRole("status").textContent).toContain("Đã chọn: Hiểu rồi");
    expect(screen.getByRole("button", { name: "Hiểu rồi" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Chưa hiểu" }));
    expect(onVote).toHaveBeenCalledWith("p1", 2);
  });

  it("giáo viên công bố khi câu còn mở: biểu đồ hiện cùng nút, vẫn bình chọn và đổi được", () => {
    const results = { counts: [3, 1, 0], voter_count: 4, eligible_count: 5 };
    const onVote = vi.fn();
    const { rerender } = render(<LivePollStudentCard polls={[poll()]} votingId={null} onVote={onVote} />);
    rerender(<LivePollStudentCard polls={[poll({ revealed: true, results_visible: true, results })]} votingId={null} onVote={onVote} />);
    expect(screen.getAllByTestId("poll-bar")).toHaveLength(3);
    expect(screen.getByText("3 · 75%")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Chưa hiểu" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(onVote).toHaveBeenCalledWith("p1", 2);
    expect(screen.getByRole("status").textContent).toContain("Chọn một đáp án.");
  });

  it("câu đã đóng: chỉ còn biểu đồ, không còn nút chọn", () => {
    const results = { counts: [3, 1, 0], voter_count: 4, eligible_count: 5 };
    const { rerender } = render(<LivePollStudentCard polls={[poll({ my_option: 0 })]} votingId={null} onVote={vi.fn()} />);
    rerender(<LivePollStudentCard polls={[poll({ my_option: 0, status: "closed", revealed: true, results_visible: true, results })]} votingId={null} onVote={vi.fn()} />);
    expect(screen.getAllByTestId("poll-bar")).toHaveLength(3);
    expect(screen.queryByRole("group", { name: "Các lựa chọn" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Giáo viên đã đóng câu hỏi.");
  });

  it("nút ẩn câu hỏi đủ lớn để chạm (>= 44px)", () => {
    render(<LivePollStudentCard polls={[poll()]} votingId={null} onVote={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Ẩn câu hỏi" }).className).toContain("size-11");
  });

  it("câu đã đóng mà học sinh chưa từng thấy mở (vào muộn) không bị dội lại; ẩn được từng câu", () => {
    const closed = poll({ id: "old", status: "closed", results_visible: true, results: { counts: [1, 0, 0], voter_count: 1, eligible_count: 1 } });
    const { container, rerender } = render(<LivePollStudentCard polls={[closed]} votingId={null} onVote={vi.fn()} />);
    expect(container.innerHTML).toBe("");
    rerender(<LivePollStudentCard polls={[closed, poll({ id: "p2" })]} votingId={null} onVote={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Ẩn câu hỏi" }));
    expect(screen.queryByTestId("poll-student-card")).toBeNull();
  });

  it("đang gửi thì khoá nút để không gửi dồn", () => {
    render(<LivePollStudentCard polls={[poll()]} votingId="p1" onVote={vi.fn()} />);
    expect((screen.getByRole("button", { name: "Hiểu rồi" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
