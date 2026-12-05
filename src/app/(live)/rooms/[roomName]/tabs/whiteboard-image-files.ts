import { api } from '@/lib/meet/api';

/**
 * Ảnh trong bảng vẽ Excalidraw: ảnh chèn vào nằm ở `files` dưới dạng data URL (base64, rất nặng nếu gửi qua realtime
 * hay lưu vào snapshot). Nên upload lên server rồi chỉ chuyền URL; bên nhận tải lại thành data URL và `addFiles`.
 */

/** File dạng Excalidraw: id, mimeType, created, dataURL. */
export type BoardFile = { id: string; mimeType?: string; created?: number; dataURL: string } & Record<string, unknown>;
export type BoardFiles = Record<string, BoardFile>;

/** Chỉ hỗ trợ chèn ảnh; Word/PDF/.excalidraw không đưa vào bảng được. */
export const ONLY_IMAGES_MESSAGE =
  'Bảng vẽ chỉ hỗ trợ chèn ảnh (PNG, JPG, GIF, WebP, SVG). Chưa hỗ trợ file Word, PDF hay file khác.';

// fileId đã upload thành công -> URL (tránh upload lại khi onChange chạy nhiều lần)
const uploadedUrlCache = new Map<string, string>();
// fileId đang upload dở -> promise chung, để các lần onChange chồng nhau không upload lại cùng một ảnh
const inFlightUploads = new Map<string, Promise<string | null>>();

/**
 * Origin của file ảnh do hệ thống upload (MinIO public endpoint). Trình duyệt người xem chỉ được tải URL nằm trên các
 * origin này, nếu không bất kỳ thành viên nào cũng bắt được trình duyệt của cả phòng GET một URL tùy ý (lộ IP/presence,
 * chạm vào mạng nội bộ của người xem). Nguồn tin cậy: biến NEXT_PUBLIC_UPLOAD_ORIGIN (nhiều origin cách nhau bằng dấu
 * phẩy), URL do chính lần upload của mình trả về, và (khi chưa cấu hình biến) file trong snapshot do backend đã kiểm.
 */
const trustedImageOrigins = new Set<string>();
const configuredImageOrigins = (process.env.NEXT_PUBLIC_UPLOAD_ORIGIN ?? '')
  .split(',')
  .map((o) => httpOrigin(o.trim()))
  .filter((o): o is string => !!o);
configuredImageOrigins.forEach((o) => trustedImageOrigins.add(o));
// URL -> data URL đã tải
const fetchedImagesCache = new Map<string, string>();

function httpOrigin(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

/** Ghi nhận origin của URL ảnh do hệ thống trả về (kết quả upload của mình). */
export function trustImageOrigin(url: string): void {
  const origin = httpOrigin(url);
  if (origin) trustedImageOrigins.add(origin);
}

/**
 * Tin các origin trong snapshot đã tải từ backend (backend chỉ lưu URL dưới MINIO_PUBLIC_ENDPOINT). Khi đã cấu hình
 * NEXT_PUBLIC_UPLOAD_ORIGIN thì chỉ tin danh sách đó.
 */
export function trustSnapshotImageOrigins(files: Record<string, any> | undefined): void {
  if (configuredImageOrigins.length > 0) return;
  for (const f of Object.values(files ?? {})) {
    if (isRemoteUrl(f?.dataURL)) trustImageOrigin(f.dataURL);
  }
}

export const isTrustedImageUrl = (url: unknown): boolean => {
  const origin = typeof url === 'string' ? httpOrigin(url) : null;
  return !!origin && trustedImageOrigins.has(origin);
};

/** Chỉ nhận ảnh nhúng dạng `data:image/`; blob:/data:text/html/... từ người khác bị bỏ. */
export const isImageDataUrl = (dataURL: unknown): dataURL is string =>
  typeof dataURL === 'string' && dataURL.startsWith('data:image/');

/** Test: xoá trạng thái module (origin tin cậy, cache, upload dở) giữa các test. */
export function resetBoardImageStateForTests(): void {
  trustedImageOrigins.clear();
  configuredImageOrigins.forEach((o) => trustedImageOrigins.add(o));
  uploadedUrlCache.clear();
  fetchedImagesCache.clear();
  inFlightUploads.clear();
}

export const isLocalDataUrl = (dataURL: unknown): dataURL is string =>
  typeof dataURL === 'string' && (dataURL.startsWith('data:') || dataURL.startsWith('blob:'));

export const isRemoteUrl = (dataURL: unknown): dataURL is string =>
  typeof dataURL === 'string' && (dataURL.startsWith('http://') || dataURL.startsWith('https://'));

/** Tải ảnh từ URL (MinIO) thành data URL để Excalidraw hiển thị. */
export async function fetchImageAsDataURL(url: string): Promise<string | null> {
  try {
    const cached = fetchedImagesCache.get(url);
    if (cached) return cached;

    const response = await fetch(url);
    if (response.ok === false) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) return null;

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataURL = reader.result as string;
        fetchedImagesCache.set(url, dataURL);
        resolve(dataURL);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch (err) {
    console.error('Failed to fetch image:', err);
    return null;
  }
}

/**
 * Upload data URL lên server, trả URL (null nếu lỗi). Đã upload trước đó thì trả lại URL cũ; đang upload dở cùng fileId
 * thì dùng chung promise đó (onChange liên tiếp không tạo thêm object trên MinIO).
 */
export function uploadImageToServer(fileId: string, dataURL: string): Promise<string | null> {
  const known = uploadedUrlCache.get(fileId);
  if (known) return Promise.resolve(known);
  const pending = inFlightUploads.get(fileId);
  if (pending) return pending;
  const task = doUpload(fileId, dataURL).finally(() => inFlightUploads.delete(fileId));
  inFlightUploads.set(fileId, task);
  return task;
}

async function doUpload(fileId: string, dataURL: string): Promise<string | null> {
  try {
    const response = await fetch(dataURL);
    const blob = await response.blob();

    const formData = new FormData();
    formData.append('file', blob, `whiteboard-${fileId}.png`);

    const result = await api.upload<{ data: { url: string } }>('/upload', formData);
    const url = result?.data?.url || (result as any)?.url;

    if (url) {
      uploadedUrlCache.set(fileId, url);
      trustImageOrigin(url);
      return url;
    }
    return null;
  } catch (err) {
    console.error('Failed to upload whiteboard image:', err);
    return null;
  }
}

/**
 * Với các file Excalidraw `files`, upload những ảnh còn là data/blob URL. Trả về:
 *  - `synced`: mọi file đã có URL máy chủ (để lưu snapshot);
 *  - `uploaded`: chỉ những file mới upload lần này (để gửi cho người khác);
 *  - `failed`: số ảnh upload lỗi.
 * `known` là các file đã đồng bộ từ trước (không xử lý lại).
 */
export async function syncBoardFiles(
  files: Record<string, any> | undefined,
  known: BoardFiles,
): Promise<{ synced: BoardFiles; uploaded: BoardFiles; failed: number }> {
  const synced: BoardFiles = { ...known };
  const uploaded: BoardFiles = {};
  let failed = 0;
  for (const [fileId, fileData] of Object.entries(files || {})) {
    if (synced[fileId]) continue;
    const dataURL = (fileData as any)?.dataURL;
    if (isRemoteUrl(dataURL)) {
      synced[fileId] = { ...fileData, id: fileId };
    } else if (isLocalDataUrl(dataURL)) {
      const url = await uploadImageToServer(fileId, dataURL);
      if (url) {
        const entry: BoardFile = { id: fileId, mimeType: fileData.mimeType, created: fileData.created, dataURL: url };
        synced[fileId] = entry;
        uploaded[fileId] = entry;
      } else {
        failed += 1;
      }
    }
  }
  return { synced, uploaded, failed };
}

/** Id các file mang URL http(s) nằm ngoài origin upload tin cậy (không được tải trực tiếp). */
export function untrustedBoardFileIds(files: Record<string, any>): string[] {
  return Object.entries(files)
    .filter(([, f]) => isRemoteUrl(f?.dataURL) && !isTrustedImageUrl(f.dataURL))
    .map(([id]) => id);
}

/**
 * Chuyển file có URL máy chủ thành data URL để `addFiles` của Excalidraw dùng. Chỉ tải URL trên origin upload tin cậy
 * và chỉ nhận data URL `data:image/`; mục khác bị bỏ.
 */
export async function resolveBoardFilesForExcalidraw(files: Record<string, any>): Promise<BoardFile[]> {
  const resolved: BoardFile[] = [];
  for (const [fileId, fileData] of Object.entries(files)) {
    const dataURL = (fileData as any)?.dataURL;
    if (isRemoteUrl(dataURL)) {
      if (!isTrustedImageUrl(dataURL)) continue;
      const fetched = await fetchImageAsDataURL(dataURL);
      if (fetched) resolved.push({ ...fileData, id: fileId, dataURL: fetched });
    } else if (isImageDataUrl(dataURL)) {
      resolved.push({ ...fileData, id: fileId });
    }
  }
  return resolved;
}
