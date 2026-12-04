"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useCreateDirectConversation } from "@/hooks/queries/use-conversations";
import { readDraft, writeDraft } from "@/lib/chat-draft";
import { useAuthStore } from "@/stores/auth.store";

// Cờ "đang tạo hội thoại" dùng chung cho mọi nút trong trang: bấm nhanh hai dòng khác nhau không được mở hai
// hội thoại và hai lần chuyển trang. Cờ nằm ngoài component để sống qua unmount (callback của mutate thì không).
let inFlight = false;
const listeners = new Set<() => void>();
function setInFlight(next: boolean) {
  if (inFlight === next) return;
  inFlight = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Chỉ để test: đưa cờ dùng chung về trạng thái ban đầu. */
export function resetDirectChatInFlight() {
  setInFlight(false);
}

/**
 * Bắt đầu (hoặc mở lại) hội thoại trực tiếp với một người rồi chuyển sang `/messages?conversation=<id>`.
 * `isPending`: nút này đang tạo (spinner). `isBusy`: có nút nào trong trang đang tạo (vô hiệu mọi nút khác).
 */
export function useStartDirectChat(options?: { forbiddenMessage?: string }) {
  const router = useRouter();
  const createConv = useCreateDirectConversation(options);
  const isBusy = useSyncExternalStore(subscribe, () => inFlight, () => false);
  const myId = useAuthStore((s) => s.user?.id ?? "");
  return {
    /** `draft`: câu soạn sẵn đặt vào ô nhập khi ô đang trống (người dùng vẫn tự bấm gửi). */
    start: (userId: string, draft?: string) => {
      if (inFlight) return;
      setInFlight(true);
      // Lỗi đã được hook tạo hội thoại báo bằng toast; ở đây chỉ nuốt để không thành unhandled rejection.
      createConv
        .mutateAsync(userId)
        .then((conv) => {
          // Không đè chữ người dùng đang soạn dở trong hội thoại đó.
          if (draft && !readDraft(myId, conv.id).trim()) writeDraft(myId, conv.id, draft);
          router.push(`/messages?conversation=${conv.id}`);
        })
        .catch(() => undefined)
        .finally(() => setInFlight(false));
    },
    isPending: createConv.isPending,
    isBusy,
    pendingUserId: createConv.isPending ? (createConv.variables ?? null) : null,
  };
}
