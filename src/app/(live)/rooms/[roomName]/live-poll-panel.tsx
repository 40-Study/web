"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LivePollCreateForm } from "./live-poll-create-form";
import { LivePollManageCard } from "./live-poll-manage-card";
import type { useLivePolls } from "./use-live-polls";
import type { LivePoll } from "@/services/live-poll.service";

interface LivePollPanelProps {
  sessionId: string;
  polls: readonly LivePoll[];
  actions: Pick<ReturnType<typeof useLivePolls>, "create" | "close" | "reveal" | "setCorrect">;
  onClose: () => void;
}

/** Ngăn "Câu hỏi nhanh" của giáo viên: tạo câu hỏi và theo dõi kết quả theo thời gian thực. Câu mới nhất ở trên cùng. */
export function LivePollPanel({ sessionId, polls, actions, onClose }: LivePollPanelProps) {
  const newestFirst = [...polls].reverse();
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="live-poll-panel">
      <div className="rl-plist__head">
        <span>Câu hỏi nhanh</span>
        <Button type="button" variant="ghost" size="icon" className="rl-icon-btn" onClick={onClose} aria-label="Đóng câu hỏi nhanh">
          <X size={18} aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <LivePollCreateForm onCreate={actions.create} />
        {newestFirst.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">Chưa có câu hỏi nào trong buổi này.</p>
        ) : (
          <ul className="space-y-3 px-3 py-3" aria-label="Các câu hỏi nhanh">
            {newestFirst.map((poll) => (
              <LivePollManageCard
                key={poll.id}
                poll={poll}
                sessionId={sessionId}
                onClose={actions.close}
                onReveal={actions.reveal}
                onSetCorrect={actions.setCorrect}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
