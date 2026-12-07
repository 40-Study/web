import { useCallback, useState } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { Message } from "@/services/conversation.service";
import { prependMessage, type MessageListData } from "./message-cache";

/**
 * Tin tới qua WebSocket TRONG LÚC lịch sử hội thoại còn đang tải: cache chưa có dữ liệu nên `prependMessage` không có gì
 * để chèn vào, và lượt tải lịch sử (chụp trước khi tin này được ghi) rồi ghi đè cache → tin biến mất khỏi khung chat dù
 * danh sách hội thoại đã hiện nó (chỉ tải lại trang mới thấy). Hook này giữ các tin đó lại và gộp vào cache theo id ngay
 * khi lịch sử về (`flush`), nên tin về trước hay sau lịch sử đều có mặt đúng một lần.
 */
export function useBufferedRealtimeMessages(messagesKey: QueryKey) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<Message[]>([]);

  /** Chèn tin vào cache; cache chưa có dữ liệu (đang tải) thì giữ lại để gộp sau. */
  const apply = useCallback(
    (message: Message) => {
      if (qc.getQueryData(messagesKey)) {
        qc.setQueryData<MessageListData>(messagesKey, (data) => prependMessage(data, message));
      } else {
        setPending((list) => [...list, message]);
      }
    },
    [qc, messagesKey],
  );

  /** Gộp các tin đã giữ vào cache (gọi khi lịch sử đã về). Không có tin giữ thì không làm gì. */
  const flush = useCallback(() => {
    if (pending.length === 0) return;
    qc.setQueryData<MessageListData>(messagesKey, (data) =>
      data ? pending.reduce<MessageListData | undefined>(prependMessage, data) : data,
    );
    setPending([]);
  }, [qc, messagesKey, pending]);

  return { apply, flush, hasPending: pending.length > 0 };
}
