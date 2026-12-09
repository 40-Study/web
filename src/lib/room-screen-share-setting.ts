/**
 * Cờ `is_screen_share_enabled` trong metadata phòng LiveKit (backend ghi cả settings của buổi vào đó): false nghĩa là giáo
 * viên đã tắt chia sẻ màn hình của học viên. Thiếu khoá hoặc metadata hỏng thì coi là bật (mặc định của buổi); việc chặn thật
 * nằm ở backend (screenshare/start trả 409 SCREEN_SHARE_DISABLED), UI chỉ phản ánh trạng thái.
 */
export function parseStudentScreenShareEnabled(metadata: string | undefined | null): boolean {
  if (!metadata) return true;
  try {
    const value = (JSON.parse(metadata) as { is_screen_share_enabled?: unknown } | null)?.is_screen_share_enabled;
    return value !== false;
  } catch {
    return true;
  }
}
