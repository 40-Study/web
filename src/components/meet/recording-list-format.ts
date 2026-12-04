import {
  recordingSource,
  type LivestreamRecording,
  type RecordingStatus,
} from "@/services/livestream-recording.service";

/** Bản ghi đã xong thì chip nói nguồn phát (link ngoài hay file trên hệ thống) thay cho "Đã lưu" chung chung. */
export function statusChip(rec: LivestreamRecording): { label: string; variant: StatusChipVariant } {
  if (rec.status === "completed" && recordingSource(rec) === "external") {
    return { label: "Link ngoài", variant: "warning" };
  }
  if (rec.status === "completed") return { label: "Đã lưu trên hệ thống", variant: STATUS_VARIANT.completed };
  return { label: STATUS_LABEL[rec.status] ?? rec.status, variant: STATUS_VARIANT[rec.status] ?? STATUS_VARIANT.failed };
}

/** Biến thể của `Badge` dùng cho chip trạng thái bản ghi. */
export type StatusChipVariant = "destructive" | "success" | "warning" | "outline";

const STATUS_LABEL: Record<RecordingStatus, string> = {
  active: "Đang ghi",
  completed: "Đã lưu",
  failed: "Lỗi",
};

const STATUS_VARIANT: Record<RecordingStatus, StatusChipVariant> = {
  active: "destructive",
  completed: "success",
  failed: "outline",
};

/** "1 giờ 05 phút" / "12 phút 30 giây"; null khi backend chưa có thời lượng. */
export function formatRecordingDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} giờ ${String(m).padStart(2, "0")} phút`;
  if (m > 0) return `${m} phút ${String(s).padStart(2, "0")} giây`;
  return `${s} giây`;
}

/**
 * Thứ tự phần, cùng luật với backend: số phần GV nhập (`part`) tăng dần, bản không có số phần xuống sau; rồi giờ bắt đầu
 * tăng dần (thiếu giờ xuống cuối); bằng nhau giữ thứ tự gốc. Sắp lại ở client để đúng dù backend trả theo thứ tự nào.
 */
export function sortRecordingParts<T extends { started_at?: string | null; part?: number | null }>(recordings: readonly T[]): T[] {
  const key = (v: number) => (Number.isNaN(v) ? Number.POSITIVE_INFINITY : v);
  const partOf = (r: T) => key(typeof r.part === "number" ? r.part : Number.NaN);
  const at = (r: T) => key(r.started_at ? Date.parse(r.started_at) : Number.NaN);
  const cmp = (x: number, y: number) => (x === y ? 0 : x < y ? -1 : 1);
  return [...recordings].sort((a, b) => cmp(partOf(a), partOf(b)) || cmp(at(a), at(b)));
}
