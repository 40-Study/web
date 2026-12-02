/**
 * Chặn đường phát lạ trước khi gắn vào <video src> (phòng thủ thêm: backend đã lọc host lúc thêm link và tự ký URL file).
 * Link ngoài chỉ nhận https. File trên hệ thống nhận https, blob: và URL cùng origin; http chỉ nhận khi trỏ về máy local
 * (MinIO dev chạy http://localhost:9000), production luôn là https.
 */
export function isPlayableRecordingUrl(url: string | null | undefined, external: boolean): url is string {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  } catch {
    return false;
  }
  if (parsed.protocol === "https:") return true;
  if (external) return false;
  if (parsed.protocol === "blob:") return true;
  if (typeof window !== "undefined" && parsed.origin === window.location.origin) return true;
  return parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
}
