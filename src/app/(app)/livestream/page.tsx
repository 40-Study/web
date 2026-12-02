"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { StudentLiveSessionCard, type StudentLiveSession } from "@/components/livestream/student-live-session-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { liveSessionKeys } from "@/hooks/queries/use-live-sessions";
import { usePagedLiveSessions } from "@/hooks/queries/use-paged-live-sessions";
import { groupLiveSessions } from "@/lib/live-session-display";
import { liveSessionService } from "@/services/live-session.service";

/**
 * A-08 (QA hồi quy 03/10): học viên trước đây không có đường nào vào danh sách buổi livestream — menu
 * không có mục này, /schedule chỉ vẽ thời khoá biểu tuần. Backend `GET /livestream` tự lọc theo người
 * gọi (host, giảng viên lớp, học viên đã ghi danh lớp), nên trang này chỉ hiện buổi học viên được xem.
 * Tải theo trang và có nút "Tải thêm": trước đây chỉ lấy 50 buổi đầu, buổi cũ hơn không xem lại được.
 * Hai tab theo `?tab=`: "Sắp diễn ra" (mặc định, buổi đang live lên đầu) và "Đã kết thúc" (danh sách gọn + bản ghi).
 */
const PAGE_SIZE = 50;
type LiveTab = "upcoming" | "past";

export default function StudentLivestreamPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab: LiveTab = searchParams?.get("tab") === "past" ? "past" : "upcoming";
  const { data, sessions, total, isLoading, isError: queryFailed, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    usePagedLiveSessions(
      liveSessionKeys.lists(),
      (page, pageSize) => liveSessionService.list({ page, page_size: pageSize }),
      PAGE_SIZE
    );
  // Chỉ coi là lỗi khi chưa có dữ liệu (refetch nền hỏng mà còn cache thì giữ danh sách đang xem).
  const isError = queryFailed && !data;
  const groups = useMemo(() => groupLiveSessions(sessions), [sessions]);
  const upcoming: StudentLiveSession[] = [...groups.live, ...groups.upcoming];
  const isEmpty = upcoming.length + groups.past.length === 0;

  // Đồng hồ đếm ngược ("Bắt đầu sau 6 giờ 20 phút") nhích mỗi phút, không cần tải lại trang.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const selectTab = (next: string) => {
    const params = new URLSearchParams(searchParams?.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  const list: StudentLiveSession[] = tab === "upcoming" ? upcoming : groups.past;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <PageHeader title="Livestream" description="Các buổi học trực tiếp của những lớp bạn đang tham gia." />

      {/* Q10 #148 H1: refetch nền lỗi mà còn danh sách cache thì giữ danh sách + báo "Thử lại". */}
      {queryFailed && data !== undefined && <StaleDataNotice resourceLabel="danh sách buổi học" onRetry={() => refetch()} />}

      {isLoading ? (
        <div className="rounded-lg border border-border p-8 text-center text-sm text-muted-foreground">Đang tải…</div>
      ) : isError ? (
        // Q9-STU-02: cùng khuôn QueryState + "Thử lại" như các trang khác.
        <QueryState isError error={error} onRetry={() => refetch()}>
          {null}
        </QueryState>
      ) : isEmpty ? (
        <div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          Chưa có buổi học trực tiếp nào cho các lớp của bạn.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <Tabs value={tab} onValueChange={selectTab}>
              <TabsList className="w-max justify-start">
                <TabsTrigger value="upcoming">Sắp diễn ra ({upcoming.length})</TabsTrigger>
                <TabsTrigger value="past">Đã kết thúc ({groups.past.length})</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          {list.length === 0 ? (
            <EmptyState
              title={tab === "upcoming" ? "Chưa có buổi nào sắp diễn ra" : "Chưa có buổi nào đã kết thúc"}
              description={tab === "upcoming" ? "Buổi học trực tiếp mới của lớp sẽ xuất hiện ở đây." : "Buổi học đã diễn ra và bản ghi sẽ xuất hiện ở đây."}
            />
          ) : (
            <ul className="space-y-3">
              {list.map((s) => (
                <StudentLiveSessionCard key={s.id} session={s} now={now} variant={tab === "upcoming" ? "upcoming" : "past"} />
              ))}
            </ul>
          )}
          {/* Số trong tab chỉ là số buổi ĐÃ TẢI; dòng này nói rõ còn bao nhiêu buổi chưa tải. */}
          <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <p data-testid="livestream-loaded-count">
              Đang hiện {sessions.length}/{Math.max(total, sessions.length)} buổi
            </p>
            {hasNextPage && (
              <Button variant="outline" onClick={() => void fetchNextPage()} isLoading={isFetchingNextPage}>
                Tải thêm buổi
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
