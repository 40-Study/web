"use client";

import { useRouter } from "next/navigation";
import { useCreateDirectConversation } from "@/hooks/queries/use-conversations";

/**
 * Bắt đầu (hoặc mở lại) hội thoại trực tiếp với một người rồi chuyển sang `/messages?conversation=<id>`.
 * `pendingUserId` cho biết dòng nào đang tạo để chỉ dòng đó hiện spinner.
 */
export function useStartDirectChat(options?: { forbiddenMessage?: string }) {
  const router = useRouter();
  const createConv = useCreateDirectConversation(options);
  return {
    start: (userId: string) =>
      createConv.mutate(userId, {
        onSuccess: (conv) => router.push(`/messages?conversation=${conv.id}`),
      }),
    isPending: createConv.isPending,
    pendingUserId: createConv.isPending ? (createConv.variables ?? null) : null,
  };
}
