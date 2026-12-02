/**
 * Chặn đường phát lạ trước khi gắn vào <video src> (phòng thủ thêm: backend đã lọc host lúc thêm link và tự ký URL file).
 * Link ngoài (người dùng dán vào) chỉ nhận https. File trên hệ thống do chính backend ký nên nhận http hoặc https ở mọi host
 * (MinIO trên IP LAN, staging http), cùng blob: và URL tương đối cùng origin; các scheme khác (javascript:, data:...) bị chặn.
 */
export function isPlayableRecordingUrl(url: string | null | undefined, external: boolean): url is string {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  } catch {
    return false;
  }
  if (external) return parsed.protocol === "https:";
  return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "blob:";
}
