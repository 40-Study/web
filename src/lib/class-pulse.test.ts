import { describe, expect, it } from "vitest";
import {
  PULSE_STALE_MS,
  applyPulse,
  buildPulseTiles,
  encodePulse,
  parsePulse,
  pruneRecords,
  pulseDestinations,
  sortPulseTiles,
  summarizePulse,
  type PulsePayload,
  type PulseRecords,
  type PulseSample,
} from "./class-pulse";

const sample = (over: Partial<PulseSample> = {}): PulsePayload => ({
  kind: "heartbeat",
  state: "focused",
  focus_score: 90,
  tab_hidden: false,
  camera_on: true,
  ts: 1,
  ...over,
});

describe("parsePulse", () => {
  it("đọc lại gói hợp lệ", () => {
    expect(parsePulse(encodePulse(sample({ state: "drifting", focus_score: 40 })))).toMatchObject({ kind: "heartbeat", state: "drifting", focus_score: 40 });
  });

  it("kẹp điểm vào 0..100 và làm tròn", () => {
    expect((parsePulse(encodePulse(sample({ focus_score: 250.4 }))) as { focus_score: number }).focus_score).toBe(100);
    expect((parsePulse(encodePulse(sample({ focus_score: -5 }))) as { focus_score: number }).focus_score).toBe(0);
  });

  it("từ chối gói hỏng, sai trạng thái, sai kiểu hoặc quá lớn", () => {
    const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    expect(parsePulse(new TextEncoder().encode("{not json"))).toBeNull();
    expect(parsePulse(bytes({ kind: "heartbeat", state: "sleepy", focus_score: 50 }))).toBeNull();
    expect(parsePulse(bytes({ kind: "heartbeat", state: "focused", focus_score: "50" }))).toBeNull();
    expect(parsePulse(bytes({ kind: "frame", data: "x" }))).toBeNull();
    expect(parsePulse(bytes(null))).toBeNull();
    expect(parsePulse(new Uint8Array(0))).toBeNull();
    expect(parsePulse(bytes({ kind: "heartbeat", state: "focused", focus_score: 50, pad: "x".repeat(2000) }))).toBeNull();
  });

  it("gói off không mang số liệu chú ý", () => {
    expect(parsePulse(encodePulse({ kind: "off", ts: 5 }))).toEqual({ kind: "off", ts: 5 });
  });
});

describe("applyPulse / pruneRecords", () => {
  it("ghi đè bản ghi cũ và lưu giờ nhận của máy giáo viên", () => {
    let records: PulseRecords = new Map();
    records = applyPulse(records, "a", sample({ state: "focused" }), 1000);
    records = applyPulse(records, "a", sample({ state: "distracted", focus_score: 20, tab_hidden: true }), 2000);
    expect(records.get("a")).toMatchObject({ state: "distracted", focusScore: 20, tabHidden: true, receivedAt: 2000, sharingOff: false });
    expect(records.size).toBe(1);
  });

  it("gói off đánh dấu tắt chia sẻ; gói sau đó bật lại", () => {
    let records = applyPulse(new Map(), "a", sample(), 1);
    records = applyPulse(records, "a", { kind: "off", ts: 2 }, 2);
    expect(records.get("a")?.sharingOff).toBe(true);
    records = applyPulse(records, "a", sample(), 3);
    expect(records.get("a")?.sharingOff).toBe(false);
  });

  it("bỏ người đã rời; giữ nguyên đối tượng khi không có gì để bỏ", () => {
    const records = applyPulse(applyPulse(new Map(), "a", sample(), 1), "b", sample(), 1);
    expect(pruneRecords(records, new Set(["a", "b"]))).toBe(records);
    const pruned = pruneRecords(records, new Set(["a"]));
    expect([...pruned.keys()]).toEqual(["a"]);
  });
});

describe("buildPulseTiles: tín hiệu cũ", () => {
  const students = [
    { identity: "a", name: "An" },
    { identity: "b", name: "Bình" },
    { identity: "c", name: "Chi" },
  ];

  it("xám sau 45 giây, chưa có dữ liệu thì waiting, tắt chia sẻ thì off", () => {
    let records: PulseRecords = new Map();
    records = applyPulse(records, "a", sample(), 0);
    records = applyPulse(records, "b", { kind: "off", ts: 1 }, 0);
    const fresh = buildPulseTiles(students, records, PULSE_STALE_MS);
    expect(fresh.map((t) => t.status)).toEqual(["focused", "off", "waiting"]);
    const stale = buildPulseTiles(students, records, PULSE_STALE_MS + 1);
    expect(stale.map((t) => t.status)).toEqual(["stale", "off", "waiting"]);
    expect(stale[0].ageSec).toBe(45);
    expect(stale[0].focusScore).toBe(90);
  });

  it("học sinh rời phòng không còn ô dù kho còn bản ghi", () => {
    const records = applyPulse(new Map(), "gone", sample(), 0);
    expect(buildPulseTiles(students, records, 1).map((t) => t.identity)).toEqual(["a", "b", "c"]);
  });
});

describe("sortPulseTiles + summarizePulse", () => {
  const records = [
    ["f1", sample({ focus_score: 95 })],
    ["f2", sample({ focus_score: 70, tab_hidden: true })],
    ["dr", sample({ state: "drifting", focus_score: 50 })],
    ["di", sample({ state: "distracted", focus_score: 20, camera_on: false })],
    ["di2", sample({ state: "distracted", focus_score: 10 })],
  ] as const;
  let store: PulseRecords = new Map();
  for (const [id, p] of records) store = applyPulse(store, id, p, 100_000);
  store = applyPulse(store, "old", sample(), 0);
  store = applyPulse(store, "off", { kind: "off", ts: 1 }, 100_000);
  const students = [...records.map(([id]) => id), "old", "off", "new"].map((id) => ({ identity: id, name: id }));
  const tiles = buildPulseTiles(students, store, 100_000 + 1000);

  it("đưa người cần chú ý lên đầu, điểm thấp trước, người không có tín hiệu cuối", () => {
    expect(sortPulseTiles(tiles).map((t) => t.identity)).toEqual(["di2", "di", "dr", "f2", "f1", "old", "new", "off"]);
  });

  it("tóm tắt chỉ tính học sinh có tín hiệu mới", () => {
    expect(summarizePulse(tiles)).toEqual({
      total: 8,
      live: 5,
      focused: 2,
      drifting: 1,
      distracted: 2,
      tabHidden: 1,
      cameraOff: 1,
      noSignal: 2,
      sharingOff: 1,
    });
  });
});

describe("pulseDestinations", () => {
  const participants = [
    { identity: "host", isManager: true },
    { identity: "ta", isManager: true },
    { identity: "s1" },
    { identity: "s2" },
  ];

  it("chỉ host và người điều hành, không có học sinh khác", () => {
    expect(pulseDestinations({ hostId: "host", selfIdentity: "s1", participants }).sort()).toEqual(["host", "ta"]);
  });

  it("không tự gửi cho mình", () => {
    expect(pulseDestinations({ hostId: "host", selfIdentity: "ta", participants })).toEqual(["host"]);
  });

  it("không biết host và không có người điều hành thì rỗng (không được phát cả phòng)", () => {
    expect(pulseDestinations({ hostId: null, selfIdentity: "s1", participants: [{ identity: "s2" }] })).toEqual([]);
  });
});
