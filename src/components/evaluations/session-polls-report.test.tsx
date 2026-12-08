import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/live-poll.service", () => ({ livePollService: { list: listMock } }));

import { renderWithQuery } from "@/test-utils/query-wrapper";
import { SessionPollsReport, SessionPollsView } from "./session-polls-report";
import type { LivePoll } from "@/services/live-poll.service";

const poll = (over: Partial<LivePoll> = {}): LivePoll => ({
  id: "p1",
  session_id: "s1",
  question: "2 + 2 = ?",
  options: ["3", "4", "5"],
  kind: "choice",
  status: "closed",
  revealed: true,
  results_visible: true,
  created_at: "2026-12-08T10:00:00Z",
  results: { counts: [1, 3, 0], voter_count: 4, eligible_count: 10, correct_option: 1 },
  ...over,
});

beforeEach(() => {
  listMock.mockReset();
});

describe("SessionPollsView", () => {
  it("liệt kê từng câu với biểu đồ, số người trả lời và tỷ lệ đúng", () => {
    renderWithQuery(<SessionPollsView polls={[poll(), poll({ id: "p2", kind: "understanding", question: "Hiểu chưa?", options: ["Hiểu rồi", "Chưa hiểu"], results: { counts: [5, 1], voter_count: 6, eligible_count: 8 } })]} />);
    const items = screen.getAllByTestId("session-poll");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("4/10 học sinh đã trả lời (40%)");
    expect(items[0].textContent).toContain("Tỷ lệ đúng 75%");
    expect(items[1].textContent).toContain("Mức hiểu bài");
    expect(items[1].textContent).not.toContain("Tỷ lệ đúng");
  });

  it("chưa có học sinh nào vào phòng thì không chia cho 0", () => {
    renderWithQuery(<SessionPollsView polls={[poll({ results: { counts: [0, 0, 0], voter_count: 0, eligible_count: 0 } })]} />);
    expect(screen.getByTestId("session-poll").textContent).toContain("Chưa có học sinh nào vào phòng");
  });

  it("buổi không có câu hỏi nào thì nói rõ", () => {
    renderWithQuery(<SessionPollsView polls={[]} />);
    expect(screen.getByText("Buổi này chưa có câu hỏi nhanh nào.")).toBeTruthy();
  });
});

describe("SessionPollsReport", () => {
  it("tải câu hỏi của buổi và hiện", async () => {
    listMock.mockResolvedValue([poll()]);
    renderWithQuery(<SessionPollsReport sessionId="s1" />);
    await waitFor(() => expect(screen.getByTestId("session-polls")).toBeTruthy());
    expect(listMock).toHaveBeenCalledWith("s1", expect.anything());
  });

  it("lỗi tải thì ẩn cả mục, không làm hỏng trang", async () => {
    listMock.mockImplementation(async () => {
      throw new Error("403");
    });
    const { container } = renderWithQuery(<SessionPollsReport sessionId="s1" />);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(listMock.mock.calls.length).toBe(1);
    expect(container.innerHTML).toBe("");
  });
});
