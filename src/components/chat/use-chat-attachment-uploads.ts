"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { conversationService } from "@/services/conversation.service";
import {
  MAX_CHAT_ATTACHMENTS,
  chatAttachmentErrorMessage,
  validateChatAttachment,
} from "@/lib/chat-attachment";

/** Một tệp trong ô soạn: đang tải lên, đã có `uploadId` (gửi được), hoặc lỗi (người dùng gỡ rồi chọn lại). */
export interface PendingAttachment {
  localId: number;
  file: File;
  /** Object URL xem trước cho ảnh (thu hồi khi gỡ/gửi/unmount). */
  previewUrl?: string;
  progress: number;
  status: "uploading" | "done" | "error";
  uploadId?: string;
  error?: string;
}

function makePreview(file: File): string | undefined {
  if (!file.type.startsWith("image/") || typeof URL.createObjectURL !== "function") return undefined;
  return URL.createObjectURL(file);
}

function revoke(item: PendingAttachment) {
  if (item.previewUrl && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(item.previewUrl);
}

/**
 * Tệp đính kèm của ô soạn: chọn tệp là tải lên ngay (kèm % tiến độ) để lúc bấm Gửi chỉ còn gửi `upload_id`.
 * Tệp sai loại/quá cỡ/quá 10 tệp bị chặn trước khi gọi server; lỗi server (hạn mức, tải quá nhanh) hiện trên chính tệp.
 */
export function useChatAttachmentUploads() {
  const [items, setItems] = useState<PendingAttachment[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const nextId = useRef(1);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      itemsRef.current.forEach(revoke);
    };
  }, []);

  const patch = useCallback((localId: number, change: Partial<PendingAttachment>) => {
    if (!mounted.current) return;
    setItems((prev) => prev.map((it) => (it.localId === localId ? { ...it, ...change } : it)));
  }, []);

  const add = useCallback(
    (files: Iterable<File>) => {
      const room = MAX_CHAT_ATTACHMENTS - itemsRef.current.length;
      const picked = Array.from(files);
      if (picked.length > room) {
        toast.error(`Mỗi tin nhắn đính kèm tối đa ${MAX_CHAT_ATTACHMENTS} tệp.`);
      }
      const accepted: PendingAttachment[] = [];
      for (const file of picked.slice(0, Math.max(0, room))) {
        const invalid = validateChatAttachment(file);
        if (invalid) {
          toast.error(`${file.name}: ${invalid}`);
          continue;
        }
        accepted.push({ localId: nextId.current++, file, previewUrl: makePreview(file), progress: 0, status: "uploading" });
      }
      if (accepted.length === 0) return;
      setItems((prev) => [...prev, ...accepted]);
      for (const item of accepted) {
        conversationService
          .uploadAttachment(item.file, (progress) => patch(item.localId, { progress }))
          .then((res) => patch(item.localId, { status: "done", progress: 100, uploadId: res.upload_id }))
          .catch((err) => patch(item.localId, { status: "error", error: chatAttachmentErrorMessage(err) }));
      }
    },
    [patch]
  );

  const remove = useCallback((localId: number) => {
    setItems((prev) => {
      const gone = prev.find((it) => it.localId === localId);
      if (gone) revoke(gone);
      return prev.filter((it) => it.localId !== localId);
    });
  }, []);

  const clear = useCallback(() => {
    itemsRef.current.forEach(revoke);
    setItems([]);
  }, []);

  const uploadIds = items.flatMap((it) => (it.status === "done" && it.uploadId ? [it.uploadId] : []));
  const isUploading = items.some((it) => it.status === "uploading");
  const hasErrors = items.some((it) => it.status === "error");

  return { items, add, remove, clear, uploadIds, isUploading, hasErrors };
}
