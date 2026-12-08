"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Eye, Lock, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LivePollBars } from "@/components/livestream/live-poll-bars";
import { getErrorMessage } from "@/lib/error-messages";
import { correctRate } from "@/lib/live-poll";
import { livePollService, type LivePoll, type LivePollVoter } from "@/services/live-poll.service";

interface LivePollManageCardProps {
  poll: LivePoll;
  sessionId: string;
  onClose: (pollId: string) => void;
  onReveal: (pollId: string) => void;
  onSetCorrect: (pollId: string, option: number | null) => void;
}

/** Một câu hỏi nhanh trong ngăn của giáo viên: biểu đồ trực tiếp, công bố, đánh dấu đáp án đúng, đóng, xem ai chọn gì. */
export function LivePollManageCard({ poll, sessionId, onClose, onReveal, onSetCorrect }: LivePollManageCardProps) {
  const [voters, setVoters] = useState<LivePollVoter[] | null>(null);
  const [showVoters, setShowVoters] = useState(false);
  const loadedOnce = useRef(false);
  const open = poll.status === "open";
  const results = poll.results;
  const rate = correctRate(results);
  const correct = results?.correct_option ?? null;

  // Danh sách "Ai chọn gì" tải lại mỗi khi số liệu đổi (có phiếu mới, đổi ý, câu hỏi vừa đóng) trong lúc đang mở.
  const resultsKey = `${poll.status}:${results?.counts?.join(",") ?? ""}`;
  const pollId = poll.id;
  useEffect(() => {
    if (!showVoters) return;
    let stale = false; // phản hồi của lần tải cũ đến muộn không được ghi đè danh sách mới hơn
    livePollService
      .getResults(sessionId, pollId)
      .then((detail) => {
        if (stale) return;
        loadedOnce.current = true;
        setVoters(detail.results?.voters ?? []);
      })
      .catch((error) => {
        if (stale) return;
        // Lần đầu lỗi thì báo và thu lại; các lần làm mới ngầm giữ danh sách cũ.
        if (!loadedOnce.current) {
          setShowVoters(false);
          toast.error(getErrorMessage(error, "Không tải được danh sách chọn đáp án."));
        }
      });
    return () => {
      stale = true;
    };
  }, [showVoters, resultsKey, sessionId, pollId]);

  const toggleVoters = () => {
    loadedOnce.current = false;
    setVoters(null);
    setShowVoters((v) => !v);
  };

  return (
    <li className="space-y-3 rounded-xl border bg-card p-3 text-card-foreground" data-testid="poll-card" data-status={poll.status}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words font-semibold">{poll.question}</p>
        <Badge variant={open ? "default" : "secondary"}>{open ? "Đang mở" : "Đã đóng"}</Badge>
      </div>
      <LivePollBars poll={poll} />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="poll-voter-count">
        <Users className="size-3.5" aria-hidden="true" />
        {results?.voter_count ?? 0}/{results?.eligible_count ?? 0} học sinh đã trả lời
        {rate !== null && <span> · Tỷ lệ đúng {rate}%</span>}
      </p>
      {poll.kind === "choice" && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Đánh dấu đáp án đúng">
          <span className="text-xs text-muted-foreground">Đáp án đúng:</span>
          {poll.options.map((label, i) => (
            <Button
              key={i}
              type="button"
              size="sm"
              className="h-11 min-w-11"
              variant={correct === i ? "default" : "outline"}
              aria-pressed={correct === i}
              title={correct === i ? "Bỏ đánh dấu đáp án đúng" : `Đánh dấu "${label}" là đáp án đúng`}
              onClick={() => onSetCorrect(poll.id, correct === i ? null : i)}
            >
              {correct === i && <Check size={14} aria-hidden="true" />}
              {String.fromCharCode(65 + i)}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {open && !poll.revealed && (
          <Button type="button" size="sm" variant="outline" onClick={() => onReveal(poll.id)}>
            <Eye size={14} aria-hidden="true" />
            Công bố cho lớp
          </Button>
        )}
        {poll.revealed && open && <Badge variant="outline">Lớp đang xem kết quả</Badge>}
        {open && (
          <Button type="button" size="sm" onClick={() => onClose(poll.id)}>
            <Lock size={14} aria-hidden="true" />
            Đóng câu hỏi
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" aria-expanded={showVoters} onClick={toggleVoters}>
          Ai chọn gì
        </Button>
      </div>
      {showVoters && voters && (
        <ul className="space-y-1 text-sm" data-testid="poll-voters">
          {voters.length === 0 && <li className="text-muted-foreground">Chưa có ai trả lời.</li>}
          {voters.map((v) => (
            <li key={v.user_id} className="flex justify-between gap-2">
              <span className="truncate">{v.user_name || "Học sinh"}</span>
              <span className="shrink-0 text-muted-foreground">{poll.options[v.option_index] ?? "?"}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
