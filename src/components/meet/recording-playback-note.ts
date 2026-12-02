import { recordingSource, type LivestreamRecording } from "@/services/livestream-recording.service";

/**
 * Dòng chú thích dưới tiêu đề. Hạn 1 giờ chỉ đúng với file trên hệ thống (URL presigned); bản ghi link ngoài phát thẳng
 * link gốc nên không có hạn đó. Chưa có bản ghi nào đã xong thì không ghi gì.
 */
export function recordingPlaybackNote(recordings: readonly LivestreamRecording[] | undefined): string | null {
  const done = (recordings ?? []).filter((r) => r.status === "completed");
  if (done.some((r) => recordingSource(r) === "hosted")) {
    return "Đường dẫn xem lại có hạn 1 giờ và được làm mới tự động khi hết hạn.";
  }
  return done.length > 0 ? "Bản ghi phát từ link gốc." : null;
}
