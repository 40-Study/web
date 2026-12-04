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
// URL -> data URL đã tải
const fetchedImagesCache = new Map<string, string>();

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
    const blob = await response.blob();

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

/** Upload data URL lên server, trả URL (null nếu lỗi). Đã upload trước đó thì trả lại URL cũ. */
export async function uploadImageToServer(fileId: string, dataURL: string): Promise<string | null> {
  const known = uploadedUrlCache.get(fileId);
  if (known) return known;
  try {
    const response = await fetch(dataURL);
    const blob = await response.blob();

    const formData = new FormData();
    formData.append('file', blob, `whiteboard-${fileId}.png`);

    const result = await api.upload<{ data: { url: string } }>('/upload', formData);
    const url = result?.data?.url || (result as any)?.url;

    if (url) {
      uploadedUrlCache.set(fileId, url);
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

/** Chuyển file có URL máy chủ thành data URL để `addFiles` của Excalidraw dùng. */
export async function resolveBoardFilesForExcalidraw(files: Record<string, any>): Promise<BoardFile[]> {
  const resolved: BoardFile[] = [];
  for (const [fileId, fileData] of Object.entries(files)) {
    const dataURL = (fileData as any)?.dataURL;
    if (isRemoteUrl(dataURL)) {
      const fetched = await fetchImageAsDataURL(dataURL);
      if (fetched) resolved.push({ ...fileData, id: fileId, dataURL: fetched });
    } else if (dataURL) {
      resolved.push({ ...fileData, id: fileId });
    }
  }
  return resolved;
}
