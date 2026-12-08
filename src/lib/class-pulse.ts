/**
 * "Nhịp lớp": trạng thái chú ý của học sinh gửi tới giáo viên theo thời gian thực qua kênh dữ liệu LiveKit.
 * Toàn bộ logic ở đây thuần (không React, không LiveKit) để kiểm thử được: định dạng gói, gom theo học sinh, phát hiện
 * tín hiệu cũ, sắp xếp ưu tiên và tóm tắt cả lớp. Gói chỉ chứa trạng thái tổng hợp, không bao giờ có khung hình hay landmark.
 */
import type { AttentionState } from "./attention-bins";

/** Topic LiveKit riêng, chỉ gửi tới giáo viên/trợ giảng (destinationIdentities), học sinh khác không nhận được. */
export const CLASS_PULSE_TOPIC = "class_pulse";
/** Chu kỳ gửi trạng thái hiện tại giữa hai lần đóng bin 30 giây. */
export const PULSE_HEARTBEAT_MS = 10_000;
/** Quá khoảng này không nhận được gói nào thì ô học sinh chuyển xám. */
export const PULSE_STALE_MS = 45_000;
const MAX_PACKET_BYTES = 1024;

export type PulseKind = "heartbeat" | "bin" | "off";

export interface PulseSample {
  kind: "heartbeat" | "bin";
  state: AttentionState;
  focus_score: number;
  tab_hidden: boolean;
  camera_on: boolean;
  ts: number;
}

/** `off`: học sinh vừa tắt chia sẻ nhịp lớp; gói cuối cùng, không kèm số liệu chú ý. */
export type PulsePayload = PulseSample | { kind: "off"; ts: number };

const STATES: readonly AttentionState[] = ["focused", "drifting", "distracted"];

export function encodePulse(payload: PulsePayload): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(payload));
}

/** Đọc gói nhận được; trả null nếu hỏng, quá lớn hoặc sai kiểu (không tin dữ liệu từ máy khác). */
export function parsePulse(bytes: Uint8Array): PulsePayload | null {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_PACKET_BYTES) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const ts = typeof data.ts === "number" && Number.isFinite(data.ts) ? data.ts : 0;
  if (data.kind === "off") return { kind: "off", ts };
  if (data.kind !== "heartbeat" && data.kind !== "bin") return null;
  if (!STATES.includes(data.state as AttentionState)) return null;
  if (typeof data.focus_score !== "number" || !Number.isFinite(data.focus_score)) return null;
  return {
    kind: data.kind,
    state: data.state as AttentionState,
    focus_score: Math.round(Math.max(0, Math.min(100, data.focus_score))),
    tab_hidden: data.tab_hidden === true,
    camera_on: data.camera_on === true,
    ts,
  };
}

/** Bản ghi mới nhất của một học sinh, kèm giờ nhận trên máy giáo viên (không tin đồng hồ của học sinh). */
export interface PulseRecord {
  state: AttentionState;
  focusScore: number;
  tabHidden: boolean;
  cameraOn: boolean;
  /** Học sinh đã chủ động tắt chia sẻ. */
  sharingOff: boolean;
  receivedAt: number;
}

export type PulseRecords = ReadonlyMap<string, PulseRecord>;

export function applyPulse(records: PulseRecords, identity: string, payload: PulsePayload, receivedAt: number): PulseRecords {
  const next = new Map(records);
  if (payload.kind === "off") {
    const prev = records.get(identity);
    next.set(identity, {
      state: prev?.state ?? "focused",
      focusScore: prev?.focusScore ?? 100,
      tabHidden: false,
      cameraOn: false,
      sharingOff: true,
      receivedAt,
    });
    return next;
  }
  next.set(identity, {
    state: payload.state,
    focusScore: payload.focus_score,
    tabHidden: payload.tab_hidden,
    cameraOn: payload.camera_on,
    sharingOff: false,
    receivedAt,
  });
  return next;
}

/** Bỏ bản ghi của người đã rời phòng; trả đúng đối tượng cũ khi không có gì để bỏ. */
export function pruneRecords(records: PulseRecords, present: ReadonlySet<string>): PulseRecords {
  let changed = false;
  const next = new Map<string, PulseRecord>();
  records.forEach((record, identity) => {
    if (present.has(identity)) next.set(identity, record);
    else changed = true;
  });
  return changed ? next : records;
}

export type PulseTileStatus = AttentionState | "stale" | "waiting" | "off";

export interface PulseTile {
  identity: string;
  name: string;
  status: PulseTileStatus;
  focusScore: number | null;
  tabHidden: boolean;
  cameraOn: boolean;
  /** Số giây kể từ gói cuối; null khi chưa nhận gói nào. */
  ageSec: number | null;
}

export interface PulseStudent {
  identity: string;
  name: string;
}

export function buildPulseTiles(students: readonly PulseStudent[], records: PulseRecords, now: number): PulseTile[] {
  return students.map((student) => {
    const record = records.get(student.identity);
    if (!record) {
      return { ...student, status: "waiting", focusScore: null, tabHidden: false, cameraOn: false, ageSec: null };
    }
    const ageMs = Math.max(0, now - record.receivedAt);
    const ageSec = Math.floor(ageMs / 1000);
    if (record.sharingOff) {
      return { ...student, status: "off", focusScore: null, tabHidden: false, cameraOn: false, ageSec };
    }
    const status: PulseTileStatus = ageMs > PULSE_STALE_MS ? "stale" : record.state;
    return {
      ...student,
      status,
      focusScore: record.focusScore,
      tabHidden: record.tabHidden,
      cameraOn: record.cameraOn,
      ageSec,
    };
  });
}

/** Thấp = cần chú ý trước: mất tập trung, lơ đễnh, rời tab, rồi mới tới người ổn và người không có tín hiệu. */
function attentionRank(tile: PulseTile): number {
  switch (tile.status) {
    case "distracted":
      return 0;
    case "drifting":
      return 1;
    case "focused":
      return tile.tabHidden ? 2 : 3;
    case "stale":
      return 4;
    case "waiting":
      return 5;
    default:
      return 6;
  }
}

export function sortPulseTiles(tiles: readonly PulseTile[]): PulseTile[] {
  return [...tiles].sort((a, b) => {
    const byRank = attentionRank(a) - attentionRank(b);
    if (byRank !== 0) return byRank;
    const byScore = (a.focusScore ?? 101) - (b.focusScore ?? 101);
    if (byScore !== 0) return byScore;
    return a.name.localeCompare(b.name, "vi");
  });
}

export interface PulseSummary {
  /** Tổng học sinh trong phòng. */
  total: number;
  /** Học sinh đang có tín hiệu mới (không xám, không tắt chia sẻ). */
  live: number;
  focused: number;
  drifting: number;
  distracted: number;
  tabHidden: number;
  cameraOff: number;
  /** Chưa có tín hiệu hoặc tín hiệu đã cũ. */
  noSignal: number;
  /** Đã tắt chia sẻ nhịp lớp. */
  sharingOff: number;
}

export function summarizePulse(tiles: readonly PulseTile[]): PulseSummary {
  const summary: PulseSummary = {
    total: tiles.length,
    live: 0,
    focused: 0,
    drifting: 0,
    distracted: 0,
    tabHidden: 0,
    cameraOff: 0,
    noSignal: 0,
    sharingOff: 0,
  };
  for (const tile of tiles) {
    if (tile.status === "stale" || tile.status === "waiting") {
      summary.noSignal += 1;
    } else if (tile.status === "off") {
      summary.sharingOff += 1;
    } else {
      summary.live += 1;
      summary[tile.status] += 1;
      if (tile.tabHidden) summary.tabHidden += 1;
      if (!tile.cameraOn) summary.cameraOff += 1;
    }
  }
  return summary;
}

interface DestinationInput {
  hostId?: string | null;
  selfIdentity?: string | null;
  participants: readonly { identity: string; isManager?: boolean }[];
}

/**
 * Danh tính được nhận nhịp lớp: host + người điều hành đang trong phòng, trừ chính mình. Danh sách rỗng nghĩa là KHÔNG gửi:
 * LiveKit hiểu `destinationIdentities` rỗng là gửi cho cả phòng, sẽ lộ trạng thái chú ý cho học sinh khác.
 */
export function pulseDestinations({ hostId, selfIdentity, participants }: DestinationInput): string[] {
  const ids = new Set<string>();
  if (hostId) ids.add(hostId);
  for (const p of participants) if (p.isManager) ids.add(p.identity);
  if (selfIdentity) ids.delete(selfIdentity);
  return [...ids];
}
