/**
 * Ảnh chèn vào bảng vẽ phòng live (công cụ Ảnh, kéo thả, dán).
 *
 * Excalidraw giữ ảnh dưới dạng `files` (fileId -> dataURL base64) tách khỏi
 * `elements`. Gói data message của LiveKit nhỏ nên KHÔNG gửi base64 qua data
 * channel: người chèn tải ảnh lên `POST /upload` (cùng cách `MiniExcalidraw`)
 * rồi chỉ gửi map fileId -> URL; bên nhận tải URL về và `addFiles`. Map này
 * cũng được lưu vào snapshot để tải lại phòng không mất ảnh.
 */
import { api } from '@/lib/meet/api';

/** Một ảnh đã có URL trên server — cùng dạng BinaryFileData của Excalidraw. */
export interface WhiteboardFile {
  id: string;
  mimeType: string;
  /** URL http(s) của ảnh đã tải lên (không bao giờ là base64 khi gửi đi). */
  dataURL: string;
  created?: number;
}

export type WhiteboardFiles = Record<string, WhiteboardFile>;

/** Ảnh server nhận được (`/upload` sniff magic bytes, không nhận SVG). */
const SUPPORTED_IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
};

export const UNSUPPORTED_FILE_MESSAGE = 'Chỉ hỗ trợ chèn ảnh (PNG, JPG, GIF, WebP).';

export function isSupportedImageFile(file: { type: string }): boolean {
  return file.type.toLowerCase() in SUPPORTED_IMAGE_TYPES;
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\//i.test(value);
}

/** dataURL cục bộ (chưa tải lên) mà Excalidraw tạo khi chèn ảnh. */
export function isLocalDataURL(value: unknown): value is string {
  return typeof value === 'string' && (value.startsWith('data:') || value.startsWith('blob:'));
}

/**
 * Lọc map file nhận từ mạng/snapshot: chỉ giữ ảnh có URL http(s) và mimeType
 * image/*. Dữ liệu đến từ client khác nên không tin (không tải `javascript:`,
 * không nhận base64 khổng lồ).
 */
export function sanitizeWhiteboardFiles(raw: unknown): WhiteboardFiles {
  const out: WhiteboardFiles = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object') continue;
    const file = value as Partial<WhiteboardFile>;
    if (!isHttpUrl(file.dataURL)) continue;
    if (typeof file.mimeType !== 'string' || !file.mimeType.toLowerCase().startsWith('image/')) continue;
    out[id] = {
      id,
      mimeType: file.mimeType,
      dataURL: file.dataURL,
      ...(typeof file.created === 'number' ? { created: file.created } : {}),
    };
  }
  return out;
}

/** Chỉ giữ ảnh còn được phần tử nào trên bảng tham chiếu (kể cả phần tử đã xoá, để Hoàn tác còn ảnh). */
export function pickReferencedFiles(elements: readonly unknown[], files: WhiteboardFiles): WhiteboardFiles {
  const out: WhiteboardFiles = {};
  for (const el of elements) {
    const fileId = (el as { fileId?: unknown } | null)?.fileId;
    if (typeof fileId === 'string' && files[fileId]) out[fileId] = files[fileId];
  }
  return out;
}

/** Tải một ảnh cục bộ (dataURL) lên server, trả URL; lỗi thì ném. */
export async function uploadWhiteboardImage(fileId: string, mimeType: string, dataURL: string): Promise<string> {
  const blob = await (await fetch(dataURL)).blob();
  const ext = SUPPORTED_IMAGE_TYPES[mimeType.toLowerCase()] ?? 'png';
  const formData = new FormData();
  formData.append('file', blob, `whiteboard-${fileId}.${ext}`);
  formData.append('folder', 'whiteboard');
  const res = await api.upload<{ data?: { url?: string }; url?: string }>('/upload', formData);
  const url = res?.data?.url ?? res?.url;
  if (!isHttpUrl(url)) throw new Error('upload không trả URL ảnh');
  return url;
}

async function urlToDataURL(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Chuẩn bị ảnh để `addFiles`: tải URL về thành dataURL (giống MiniExcalidraw);
 * nếu không tải được (CORS...) thì đưa thẳng URL để trình duyệt tự vẽ.
 */
export async function resolveFilesForEditor(files: WhiteboardFiles): Promise<WhiteboardFile[]> {
  const list = Object.values(files);
  return Promise.all(list.map(async (file) => ({
    ...file,
    created: file.created ?? Date.now(),
    dataURL: (await urlToDataURL(file.dataURL)) ?? file.dataURL,
  })));
}
