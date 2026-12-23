"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isOpenActionKind, type AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";
import { AbsenceDecisionCard } from "./ai-absence-decision-card";
import { FALLBACK_LABELS, type ConfirmResult } from "./ai-action-card-parts";
import { isOperationKind } from "./ai-action-executors";
import { LiveAssignmentActionCard } from "./ai-live-assignment-card";
import { MessageActionCard } from "./ai-message-action-card";
import { OperationActionCard } from "./ai-operation-card";

/** Thẻ điều hướng: chỉ là liên kết nội bộ (khoá học, bài học, lớp, trang chấm bài, học phí...), không thay đổi dữ liệu. */
function OpenActionCard({ action }: { action: AiChatAction }) {
  if (!action.href) return null;
  return (
    <li>
      <Button asChild variant="outline" size="sm" className="h-auto max-w-full py-2 text-primary">
        <Link href={action.href}>
          <span className="truncate">{action.label || FALLBACK_LABELS[action.kind]}</span>
          <ArrowUpRight className="ml-1.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </Button>
    </li>
  );
}

const isMessageKind = (kind: string) => kind.startsWith("message_");

interface Props {
  actions: AiChatAction[];
  statuses?: ChatActionStatus[];
  onStatus: (index: number, status: ChatActionStatus) => boolean | void;
}

/** Các thẻ hành động AI đề xuất dưới câu trả lời. Từ hai thẻ nhắn tin chưa gửi trở lên có nút "Gửi tất cả". */
export function AiActionCards({ actions, statuses, onStatus }: Props) {
  const senders = useRef(new Map<number, () => Promise<ConfirmResult>>());
  const [batch, setBatch] = useState<{ running: boolean; done: number; failed: number } | null>(null);
  if (actions.length === 0) return null;

  const pendingMessages = actions
    .map((action, index) => ({ action, index }))
    .filter(({ action, index }) => isMessageKind(action.kind) && (statuses?.[index] ?? "pending") === "pending");

  const sendAll = async () => {
    setBatch({ running: true, done: 0, failed: 0 });
    let done = 0;
    let failed = 0;
    // Lần lượt từng thẻ (không dồn dập API); mỗi thẻ tự báo kết quả và lỗi của riêng nó.
    for (const { index } of pendingMessages) {
      const send = senders.current.get(index);
      if (!send) continue;
      const result = await send();
      if (result === "done") done += 1;
      else if (result === "failed") failed += 1;
      setBatch({ running: true, done, failed });
    }
    setBatch({ running: false, done, failed });
  };

  return (
    <div className="mt-3 space-y-2">
      <ul aria-label="Hành động được đề xuất" className="space-y-2">
        {actions.map((action, index) => {
          const key = `${action.kind}:${action.target_id}:${index}`;
          const status = statuses?.[index] ?? "pending";
          const setStatus = (next: ChatActionStatus) => onStatus(index, next);
          if (isOpenActionKind(action.kind)) return <OpenActionCard key={key} action={action} />;
          if (action.kind === "approve_absence_request" || action.kind === "reject_absence_request") {
            return <AbsenceDecisionCard key={key} action={action} status={status} onStatus={setStatus} />;
          }
          if (action.kind === "create_live_assignment") {
            return <LiveAssignmentActionCard key={key} action={action} status={status} onStatus={setStatus} />;
          }
          if (isOperationKind(action.kind)) {
            return <OperationActionCard key={key} action={action} status={status} onStatus={setStatus} />;
          }
          return (
            <MessageActionCard
              key={key}
              action={action}
              status={status}
              onStatus={setStatus}
              register={(send) => {
                senders.current.set(index, send);
                return () => {
                  if (senders.current.get(index) === send) senders.current.delete(index);
                };
              }}
            />
          );
        })}
      </ul>
      {(pendingMessages.length >= 2 || batch) && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {batch && (
            <p role="status" className="text-xs text-muted-foreground">
              {batch.running ? "Đang gửi lần lượt… " : ""}Đã gửi {batch.done}
              {batch.failed ? ` · ${batch.failed} thẻ lỗi, xem chi tiết ở từng thẻ` : ""}
            </p>
          )}
          {pendingMessages.length >= 2 && (
            <Button type="button" size="sm" disabled={batch?.running} onClick={() => void sendAll()}>
              {batch?.running ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              )}
              Gửi tất cả ({pendingMessages.length})
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
