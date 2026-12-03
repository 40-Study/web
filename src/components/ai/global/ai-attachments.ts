/**
 * Đính kèm ngữ cảnh cho câu hỏi AI: người dùng chọn khoá học, bài học, buổi học, con hoặc lớp của mình để AI biết
 * đang hỏi về đối tượng nào. Web chỉ gửi `{kind, id}`; backend kiểm quyền từng mục rồi mới đưa tiêu đề vào ngữ cảnh.
 */
import { AI_CHAT_MAX_ATTACHMENTS, type AiChatAttachment, type AiChatAttachmentKind } from "@/services/ai.service";

/** Mục đính kèm kèm tiêu đề để hiện chip; `title` không gửi lên backend. */
export interface AiAttachmentItem extends AiChatAttachment {
  title: string;
}

export const ATTACHMENT_KIND_LABELS: Record<AiChatAttachmentKind, string> = {
  course: "Khoá học",
  lesson: "Bài học",
  video: "Video",
  session: "Buổi học",
  child: "Con",
  class: "Lớp",
};

export const ATTACHMENT_LIMIT_MESSAGE = `Chỉ đính kèm được tối đa ${AI_CHAT_MAX_ATTACHMENTS} mục cho mỗi câu hỏi.`;

export const isSameAttachment = (a: AiChatAttachment, b: AiChatAttachment) => a.kind === b.kind && a.id === b.id;

export type AddAttachmentResult =
  | { added: true; list: AiAttachmentItem[] }
  | { added: false; list: AiAttachmentItem[]; reason: "limit" | "duplicate" | "invalid" };

/** Thêm một mục; từ chối khi trùng, thiếu id hoặc đã đủ giới hạn (danh sách trả về giữ nguyên). */
export function addAttachment(list: AiAttachmentItem[], item: AiAttachmentItem): AddAttachmentResult {
  if (!item.id) return { added: false, list, reason: "invalid" };
  if (list.some((a) => isSameAttachment(a, item))) return { added: false, list, reason: "duplicate" };
  if (list.length >= AI_CHAT_MAX_ATTACHMENTS) return { added: false, list, reason: "limit" };
  return { added: true, list: [...list, item] };
}

export function removeAttachment(list: AiAttachmentItem[], item: AiChatAttachment): AiAttachmentItem[] {
  return list.filter((a) => !isSameAttachment(a, item));
}

/** Phần gửi lên backend: chỉ `{kind, id}`, cắt ở giới hạn để không bao giờ vượt hợp đồng. */
export function toRequestAttachments(list: AiChatAttachment[] | undefined): AiChatAttachment[] | undefined {
  if (!list || list.length === 0) return undefined;
  return list.slice(0, AI_CHAT_MAX_ATTACHMENTS).map(({ kind, id }) => ({ kind, id }));
}
