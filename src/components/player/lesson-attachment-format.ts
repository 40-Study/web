/** Hiển thị dung lượng tệp kiểu Việt Nam (dấu phẩy thập phân). Dùng chung cho học viên + trình soạn GV. */
export function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} KB`;
  return `${(kb / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
}

/** Nhãn loại tệp ngắn từ đuôi tên (PDF, DOCX...) — mime của Office dài và khó đọc. */
export function attachmentKindLabel(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 && dot < fileName.length - 1 ? fileName.slice(dot + 1).toUpperCase() : "TỆP";
}
