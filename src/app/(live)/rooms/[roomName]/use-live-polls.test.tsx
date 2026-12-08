import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { service, toastError } = vi.hoisted(() => ({
  service: { list: vi.fn(), vote: vi.fn(), create: vi.fn(), close: vi.fn(), reveal: vi.fn(), setCorrect: vi.fn() },
  toastError: vi.fn(),
}));
vi.mock("@/services/live-poll.service", () => ({ livePollService: service }));
vi.mock("sonner", () => ({ toast: { error: toastError } }));

import { useLivePolls } from "./use-live-polls";
import type { LivePoll } from "@/services/live-poll.service";

const poll = (over: Partial<LivePoll> = {}): LivePoll => ({
  id: "p1",
  session_id: "s1",
  question: "Q",
  options: ["a", "b"],
  kind: "choice",
  status: "open",
  revealed: false,
  results_visible: false,
  created_at: "2026-12-08T10:00:00Z",
  ...over,
});
const packet = (p: LivePoll, timestamp: number, type: "poll_opened" | "poll_updated" | "poll_closed" = "poll_updated") => ({ type, poll: p, timestamp });

beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset());
  toastError.mockReset();
  service.list.mockResolvedValue([]);
});

describe("useLivePolls", () => {
  it("vào muộn: tải câu hỏi của phiên từ REST", async () => {
    service.list.mockResolvedValue([poll({ my_option: 1 })]);
    const { result } = renderHook(() => useLivePolls({ sessionId: "s1" }));
    await waitFor(() => expect(result.current.polls).toHaveLength(1));
    expect(result.current.polls[0].my_option).toBe(1);
    expect(service.list).toHaveBeenCalledWith("s1", expect.anything());
  });

  it("gói máy chủ thêm/cập nhật câu hỏi; gói cũ hơn bị bỏ; gói của phiên khác bị bỏ", async () => {
    const { result } = renderHook(() => useLivePolls({ sessionId: "s1" }));
    await waitFor(() => expect(service.list).toHaveBeenCalled());
    act(() => result.current.handlePacket(packet(poll(), 100, "poll_opened")));
    act(() => result.current.handlePacket(packet(poll({ results: { counts: [2, 1], voter_count: 3, eligible_count: 5 } }), 300)));
    act(() => result.current.handlePacket(packet(poll({ results: { counts: [0, 0], voter_count: 0, eligible_count: 5 } }), 200)));
    expect(result.current.polls[0].results?.voter_count).toBe(3);
    act(() => result.current.handlePacket(packet(poll({ id: "other", session_id: "s2" }), 400)));
    expect(result.current.polls.map((p) => p.id)).toEqual(["p1"]);
    act(() => result.current.handlePacket(packet(poll({ status: "closed", results_visible: true }), 500, "poll_closed")));
    expect(result.current.polls[0]).toMatchObject({ status: "closed", results_visible: true });
  });

  it("gói còn mở đến muộn (mốc mới hơn gói đóng) không ghi đè số liệu cuối của câu đã đóng", async () => {
    const final = { counts: [0, 5], voter_count: 5, eligible_count: 6 };
    const { result } = renderHook(() => useLivePolls({ sessionId: "s1" }));
    await waitFor(() => expect(service.list).toHaveBeenCalled());
    act(() => result.current.handlePacket(packet(poll({ status: "closed", results_visible: true, results: final }), 500, "poll_closed")));
    act(() => result.current.handlePacket(packet(poll({ results: { counts: [0, 3], voter_count: 3, eligible_count: 6 } }), 600)));
    expect(result.current.polls[0]).toMatchObject({ status: "closed", results: final });
  });

  it("bình chọn: hiện lựa chọn ngay, gộp kết quả máy chủ", async () => {
    service.vote.mockResolvedValue(poll({ my_option: 1 }));
    const { result } = renderHook(() => useLivePolls({ sessionId: "s1" }));
    act(() => result.current.handlePacket(packet(poll(), 1, "poll_opened")));
    await act(() => result.current.vote("p1", 1));
    expect(service.vote).toHaveBeenCalledWith("s1", "p1", 1);
    expect(result.current.polls[0].my_option).toBe(1);
    expect(result.current.votingId).toBeNull();
  });

  it("máy chủ từ chối (câu đã đóng): trả về lựa chọn cũ, báo lỗi và tải lại", async () => {
    service.vote.mockRejectedValue(new Error("Câu hỏi đã đóng"));
    const { result } = renderHook(() => useLivePolls({ sessionId: "s1" }));
    act(() => result.current.handlePacket(packet(poll({ my_option: 0 }), 1, "poll_opened")));
    service.list.mockClear();
    await act(() => result.current.vote("p1", 1));
    expect(result.current.polls[0].my_option).toBe(0);
    expect(toastError).toHaveBeenCalled();
    expect(service.list).toHaveBeenCalled();
  });

  it("tạo câu hỏi: gộp kết quả trả về và báo thành công", async () => {
    service.create.mockResolvedValue(poll({ id: "new" }));
    const { result } = renderHook(() => useLivePolls({ sessionId: "s1" }));
    let ok = false;
    await act(async () => {
      ok = await result.current.create({ kind: "understanding" });
    });
    expect(ok).toBe(true);
    expect(result.current.polls.map((p) => p.id)).toEqual(["new"]);
  });
});
