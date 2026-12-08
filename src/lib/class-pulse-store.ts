/**
 * Kho nhỏ giữ bản ghi nhịp lớp bên ngoài React: gói tới mỗi vài giây không làm RoomClient render lại, chỉ ngăn "Nhịp lớp"
 * (khi đang mở) đăng ký qua `useSyncExternalStore` mới cập nhật.
 */
import { applyPulse, pruneRecords, type PulsePayload, type PulseRecords } from "./class-pulse";

export interface PulseStore {
  apply: (identity: string, payload: PulsePayload, receivedAt?: number) => void;
  prune: (present: ReadonlySet<string>) => void;
  clear: () => void;
  getSnapshot: () => PulseRecords;
  subscribe: (listener: () => void) => () => void;
}

export function createPulseStore(): PulseStore {
  let records: PulseRecords = new Map();
  const listeners = new Set<() => void>();
  const set = (next: PulseRecords) => {
    if (next === records) return;
    records = next;
    listeners.forEach((listener) => listener());
  };
  return {
    apply: (identity, payload, receivedAt = Date.now()) => set(applyPulse(records, identity, payload, receivedAt)),
    prune: (present) => set(pruneRecords(records, present)),
    clear: () => set(new Map()),
    getSnapshot: () => records,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
