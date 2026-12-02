import {
  recordingSource,
  type LivestreamRecording,
  type RecordingStatus,
} from "@/services/livestream-recording.service";

/** Bản ghi đã xong thì chip nói nguồn phát (link ngoài hay file trên hệ thống) thay cho "Đã lưu" chung chung. */
export function statusChip(rec: LivestreamRecording): { label: string; className: string } {
  if (rec.status === "completed" && recordingSource(rec) === "external") {
    return { label: "Link ngoài", className: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" };
  }
  if (rec.status === "completed") return { label: "Đã lưu trên hệ thống", className: STATUS_CLASS.completed };
  return { label: STATUS_LABEL[rec.status] ?? rec.status, className: STATUS_CLASS[rec.status] ?? STATUS_CLASS.failed };
}

const STATUS_LABEL: Record<RecordingStatus, string> = {
  active: "Đang ghi",
  completed: "Đã lưu",
  failed: "Lỗi",
};

const STATUS_CLASS: Record<RecordingStatus, string> = {
  active: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  failed: "bg-muted text-muted-foreground dark:bg-white/10 dark:text-gray-300",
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
