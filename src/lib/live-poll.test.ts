import { describe, expect, it } from "vitest";
import { correctRate, mergePoll, parseLivePollPacket, pollBars, LIVE_POLL_TOPIC } from "./live-poll";
import type { LivePoll } from "@/services/live-poll.service";

const poll = (over: Partial<LivePoll> = {}): LivePoll => ({
  id: "p1",
  session_id: "s1",
  question: "2 + 2?",
  options: ["3", "4", "5"],
  kind: "choice",
  status: "open",
  revealed: false,
  results_visible: false,
  created_at: "2026-12-08T10:00:00Z",
  ...over,
});
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const packet = (over: Record<string, unknown> = {}) => ({ type: "poll_updated", session_id: "s1", poll: poll(), timestamp: 5, ...over });

describe("parseLivePollPacket", () => {
  it("đọc gói hợp lệ do máy chủ phát", () => {
    expect(parseLivePollPacket(bytes(packet()), LIVE_POLL_TOPIC, undefined)).toMatchObject({ type: "poll_updated", timestamp: 5, poll: { id: "p1" } });
  });

  it("bỏ gói do người trong phòng gửi, sai topic, hỏng hoặc sai hình dạng", () => {
    expect(parseLivePollPacket(bytes(packet()), LIVE_POLL_TOPIC, "student-1")).toBeNull();
    expect(parseLivePollPacket(bytes(packet()), "whiteboard", undefined)).toBeNull();
    expect(parseLivePollPacket(new TextEncoder().encode("{oops"), LIVE_POLL_TOPIC, undefined)).toBeNull();
    expect(parseLivePollPacket(bytes(packet({ type: "poll_deleted" })), LIVE_POLL_TOPIC, undefined)).toBeNull();
    expect(parseLivePollPacket(bytes(packet({ poll: poll({ options: ["chỉ một"] }) })), LIVE_POLL_TOPIC, undefined)).toBeNull();
    expect(parseLivePollPacket(bytes(packet({ poll: { ...poll(), status: "weird" } })), LIVE_POLL_TOPIC, undefined)).toBeNull();
    expect(parseLivePollPacket(bytes(packet({ poll: { ...poll(), results: { counts: "x" } } })), LIVE_POLL_TOPIC, undefined)).toBeNull();
    expect(parseLivePollPacket(new Uint8Array(0), LIVE_POLL_TOPIC, undefined)).toBeNull();
  });
});

describe("mergePoll", () => {
  it("thêm câu mới theo thứ tự tạo và cập nhật câu cũ tại chỗ", () => {
    const a = poll({ id: "a", created_at: "2026-12-08T10:00:00Z" });
    const b = poll({ id: "b", created_at: "2026-12-08T10:05:00Z" });
    expect(mergePoll(mergePoll([], b), a).map((p) => p.id)).toEqual(["a", "b"]);
    expect(mergePoll([a, b], { ...a, question: "mới" }).map((p) => p.question)).toEqual(["mới", "2 + 2?"]);
  });

  it("giữ lựa chọn của mình khi gói phát (không mang my_option) tới", () => {
    const mine = poll({ my_option: 1 });
    expect(mergePoll([mine], poll({ results: { counts: [0, 1, 0], voter_count: 1, eligible_count: 3 } }))[0].my_option).toBe(1);
  });

  it("bản cũ không làm lùi trạng thái: đã đóng/đã công bố không quay lại", () => {
    const closed = poll({ status: "closed", revealed: true, results_visible: true, results: { counts: [0, 2, 0], voter_count: 2, eligible_count: 3 } });
    const stale = mergePoll([closed], poll({ status: "open" }))[0];
    expect(stale).toMatchObject({ status: "closed", revealed: true, results_visible: true });
    expect(stale.results?.voter_count).toBe(2); // gói mở (không số liệu) không xoá số liệu đã có
  });

  it("câu đã đóng không nhận lại số liệu từ gói còn mở đến muộn", () => {
    const final = { counts: [0, 5, 0], voter_count: 5, eligible_count: 6, correct_option: 1 };
    const closed = poll({ status: "closed", results_visible: true, results: final });
    const staleOpen = poll({ status: "open", results: { counts: [0, 3, 0], voter_count: 3, eligible_count: 6 } });
    expect(mergePoll([closed], staleOpen)[0].results).toEqual(final);
    // Gói đóng mới hơn vẫn cập nhật (vd đổi đáp án đúng sau khi đóng).
    const marked = poll({ status: "closed", results_visible: true, results: { ...final, correct_option: 2 } });
    expect(mergePoll([closed], marked)[0].results?.correct_option).toBe(2);
    // Câu còn mở vẫn nhận số liệu mới như thường.
    expect(mergePoll([poll({ results: staleOpen.results })], poll({ results: final }))[0].results).toEqual(final);
  });

  it("đóng câu hỏi làm kết quả hiện cho học sinh", () => {
    expect(mergePoll([poll()], poll({ status: "closed" }))[0].results_visible).toBe(true);
  });
});

describe("pollBars / correctRate", () => {
  const results = { counts: [1, 3, 0], voter_count: 4, eligible_count: 10, correct_option: 1 };

  it("tính số phiếu và phần trăm, đánh dấu đáp án đúng", () => {
    expect(pollBars(["3", "4", "5"], results).map((b) => [b.count, b.percent, b.isCorrect])).toEqual([
      [1, 25, false],
      [3, 75, true],
      [0, 0, false],
    ]);
  });

  it("chưa có số liệu thì toàn 0%", () => {
    expect(pollBars(["a", "b"], undefined).map((b) => b.percent)).toEqual([0, 0]);
  });

  it("tỷ lệ đúng chỉ có khi đã đánh dấu đáp án và có người trả lời", () => {
    expect(correctRate(results)).toBe(75);
    expect(correctRate({ ...results, correct_option: null })).toBeNull();
    expect(correctRate({ ...results, voter_count: 0, counts: [0, 0, 0] })).toBeNull();
    expect(correctRate(undefined)).toBeNull();
  });
});
