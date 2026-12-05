import { describe, expect, it } from "vitest";
import { buildCandidates, computeWheelRotation, pickerEmptyMessage, pickWinnerIndex } from "./random-picker-logic";

const p = (identity: string, name = identity) => ({ identity, name });

describe("buildCandidates", () => {
  const participants = [p("teacher"), p("co-teacher"), p("s1"), p("s2"), p("guest")];
  const roster = [p("s1"), p("s2"), p("s3")];

  it("trong phòng, có roster: chỉ học sinh của lớp đang ở trong phòng (bỏ host, GV đồng giảng, khách)", () => {
    expect(buildCandidates({ mode: "room", participants, hostId: "teacher", roster }).map((x) => x.identity)).toEqual(["s1", "s2"]);
  });
  it("trong phòng, chưa có roster: chỉ bỏ host", () => {
    expect(buildCandidates({ mode: "room", participants, hostId: "teacher", roster: null }).map((x) => x.identity)).toEqual(["co-teacher", "s1", "s2", "guest"]);
  });
  it("trong phòng: đồng giảng viên mang cờ manager không bao giờ trúng, kể cả khi roster tải lỗi", () => {
    const withManager = [p("teacher"), { ...p("co-teacher"), isManager: true }, p("s1"), p("s2")];
    expect(buildCandidates({ mode: "room", participants: withManager, hostId: "teacher", roster: null }).map((x) => x.identity)).toEqual(["s1", "s2"]);
    expect(buildCandidates({ mode: "room", participants: withManager, hostId: null, roster: null }).map((x) => x.identity)).toEqual(["teacher", "s1", "s2"]);
    expect(buildCandidates({ mode: "room", participants: withManager, hostId: "teacher", roster }).map((x) => x.identity)).toEqual(["s1", "s2"]);
  });
  it("phòng chỉ có giáo viên thì rỗng", () => {
    expect(buildCandidates({ mode: "room", participants: [p("teacher")], hostId: "teacher", roster })).toEqual([]);
  });
  it("cả lớp: lấy nguyên roster, không phụ thuộc người trong phòng", () => {
    expect(buildCandidates({ mode: "class", participants: [p("teacher")], hostId: "teacher", roster }).map((x) => x.identity)).toEqual(["s1", "s2", "s3"]);
    expect(buildCandidates({ mode: "class", participants, hostId: "teacher", roster: null })).toEqual([]);
  });
});

describe("pickWinnerIndex", () => {
  it("nằm trong [0, count) và -1 khi rỗng", () => {
    expect(pickWinnerIndex(0)).toBe(-1);
    expect(pickWinnerIndex(5, () => 0.999999)).toBe(4);
    expect(pickWinnerIndex(5, () => 0)).toBe(0);
  });
});

describe("computeWheelRotation", () => {
  // Điểm dưới kim (đỉnh) sau khi quay R độ là (360 - R) mod 360; ô i chiếm [i*seg, (i+1)*seg].
  const indexUnderPointer = (rotation: number, total: number) => {
    const angle = (((360 - rotation) % 360) + 360) % 360;
    return Math.floor(angle / (360 / total));
  };

  it("kim dừng đúng ô trúng với mọi vị trí bắt đầu, số ô, độ lệch", () => {
    for (const total of [1, 2, 3, 7, 10, 31]) {
      for (let winner = 0; winner < total; winner++) {
        for (const start of [0, 123.4, 1800.5, -90]) {
          for (const jitter of [-0.4, 0, 0.4]) {
            const next = computeWheelRotation({ currentRotation: start, winnerIndex: winner, total, fullSpins: 9, jitter });
            expect(indexUnderPointer(next, total)).toBe(winner);
            expect(next - start).toBeGreaterThanOrEqual(9 * 360);
          }
        }
      }
    }
  });
});

describe("pickerEmptyMessage", () => {
  it("null khi có người; nêu lý do khi rỗng", () => {
    expect(pickerEmptyMessage("room", "ready", 3)).toBeNull();
    expect(pickerEmptyMessage("room", "ready", 0)).toContain("trong phòng");
    expect(pickerEmptyMessage("class", "loading", 0)).toContain("Đang tải");
    expect(pickerEmptyMessage("class", "error", 0)).toContain("Không tải được");
    expect(pickerEmptyMessage("class", "unavailable", 0)).toContain("chưa gắn");
    expect(pickerEmptyMessage("class", "ready", 0)).toContain("Lớp chưa có");
  });
});
