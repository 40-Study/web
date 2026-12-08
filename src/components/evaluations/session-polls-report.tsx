"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LivePollBars } from "@/components/livestream/live-poll-bars";
import { correctRate } from "@/lib/live-poll";
import { livePollService, type LivePoll } from "@/services/live-poll.service";

/** "4/10 học sinh đã trả lời (40%)": mẫu số là số học sinh đã vào phòng, chốt lúc đóng câu hỏi. */
function answeredLabel(poll: LivePoll): string {
  const answered = poll.results?.voter_count ?? 0;
  const eligible = poll.results?.eligible_count ?? 0;
  if (eligible <= 0) return "Chưa có học sinh nào vào phòng";
  return `${answered}/${eligible} học sinh đã trả lời (${Math.round((answered / eligible) * 100)}%)`;
}

/** Các câu hỏi nhanh của buổi (dữ liệu đã tải): từng câu kèm biểu đồ, số người trả lời và tỷ lệ đúng. Tách khỏi phần tải để test. */
export function SessionPollsView({ polls }: { polls: LivePoll[] }) {
  return (
    <section aria-label="Câu hỏi nhanh trong buổi" className="rounded-2xl border border-border/70 bg-card p-4 sm:p-6" data-testid="session-polls">
      <h3 className="font-semibold">Câu hỏi nhanh trong buổi</h3>
      {polls.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Buổi này chưa có câu hỏi nhanh nào.</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {polls.map((poll) => {
            const rate = correctRate(poll.results);
            return (
              <li key={poll.id} data-testid="session-poll" className="space-y-3 rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 break-words font-medium">{poll.question}</p>
                  <div className="flex gap-1.5">
                    {poll.kind === "understanding" && <Badge variant="outline">Mức hiểu bài</Badge>}
                    <Badge variant={poll.status === "open" ? "default" : "secondary"}>{poll.status === "open" ? "Chưa đóng" : "Đã đóng"}</Badge>
                  </div>
                </div>
                <LivePollBars poll={poll} />
                <p className="text-sm text-muted-foreground">
                  {answeredLabel(poll)}
                  {rate !== null && (
                    <>
                      {" "}
                      · Tỷ lệ đúng <strong className="text-foreground">{rate}%</strong>
                    </>
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Tải các câu hỏi nhanh của buổi (`GET /livestream/:id/polls`) và hiện trong báo cáo cho giáo viên. Lỗi hoặc không có thì ẩn. */
export function SessionPollsReport({ sessionId }: { sessionId: string }) {
  const query = useQuery({
    queryKey: ["live-polls", sessionId],
    queryFn: ({ signal }) => livePollService.list(sessionId, signal),
    staleTime: 30_000,
    retry: false,
  });
  if (query.isLoading) {
    return (
      <div role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Đang tải câu hỏi nhanh…
      </div>
    );
  }
  if (query.isError || !query.data) return null;
  return <SessionPollsView polls={query.data} />;
}
