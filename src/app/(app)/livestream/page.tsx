"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common/page-header";
import { ScrollFadeStrip } from "@/components/common/scroll-fade-strip";
import { QueryState } from "@/components/common/query-state";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { staleQueries } from "@/components/common/stale-queries";
import { StudentLiveSessionCard, type StudentLiveSession } from "@/components/livestream/student-live-session-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { liveSessionKeys } from "@/hooks/queries/use-live-sessions";
import { usePagedLiveSessions } from "@/hooks/queries/use-paged-live-sessions";
import { groupLiveSessions } from "@/lib/live-session-display";
import { liveSessionService, type LiveSessionListParams } from "@/services/live-session.service";
import { SectionSkeleton } from "@/components/ui/page-skeletons";

/**
 * A-08 (QA hồi quy 03/10): học viên trước đây không có đường nào vào danh sách buổi livestream — menu
 * không có mục này, /schedule chỉ vẽ thời khoá biểu tuần. Backend `GET /livestream` tự lọc theo người
 * gọi (host, giảng viên lớp, học viên đã ghi danh lớp), nên trang này chỉ hiện buổi học viên được xem.
 * Hai tab theo `?tab=`, MỖI TAB MỘT TRUY VẤN theo `status` của API (danh sách sắp theo ngày tạo, nên lọc ở web trên các
 * trang đã tải sẽ bỏ sót buổi đang/sắp diễn ra nằm ở trang sau): "Sắp diễn ra" = live + scheduled (nhỏ, tải hết các trang
 * để đang live lên đầu và xếp theo giờ đúng), "Đã kết thúc" = ended + cancelled (tải thêm theo trang). Số trên tab là
 * `total` của từng truy vấn.
 */
type LiveTab = "upcoming" | "past";
/** Tab "Sắp diễn ra" nhỏ nên tải hết (50/trang); tab "Đã kết thúc" dài nên 20 buổi/trang + "Tải thêm buổi". */
const PAGE_SIZE: Record<LiveTab, number> = { upcoming: 50, past: 20 };
const STATUS: Record<LiveTab, NonNullable<LiveSessionListParams["status"]>> = {
  upcoming: "live,scheduled",
  past: "ended,cancelled",
};

function useTabSessions(tab: LiveTab) {
  return usePagedLiveSessions(
    liveSessionKeys.list({ status: STATUS[tab] }),
    (page, pageSize) => liveSessionService.list({ status: STATUS[tab], page, page_size: pageSize }),
    PAGE_SIZE[tab]
  );
}

function StudentLivestreamContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab: LiveTab = searchParams?.get("tab") === "past" ? "past" : "upcoming";
  const upcomingQuery = useTabSessions("upcoming");
  const pastQuery = useTabSessions("past");
  const active = tab === "upcoming" ? upcomingQuery : pastQuery;

  // Tab "Sắp diễn ra" nhỏ: tải nốt các trang sau để buổi đang live luôn lên đầu và thứ tự theo giờ không phụ thuộc trang.
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = upcomingQuery;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const isLoading = upcomingQuery.isLoading || pastQuery.isLoading;
  // Chỉ coi là lỗi khi truy vấn lỗi MÀ chưa có dữ liệu (refetch nền hỏng mà còn cache thì giữ danh sách đang xem).
  const failed = [upcomingQuery, pastQuery].find((q) => q.isError && !q.data);
  const stale = staleQueries([upcomingQuery, pastQuery]);

  const groups = groupLiveSessions(upcomingQuery.sessions);
  const upcoming: StudentLiveSession[] = [...groups.live, ...groups.upcoming];
  const past: StudentLiveSession[] = groupLiveSessions(pastQuery.sessions).past;
  const list = tab === "upcoming" ? upcoming : past;
  const isEmpty = upcomingQuery.total + pastQuery.total === 0 && upcoming.length + past.length === 0;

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

  return (
    <>
      {/* Q10 #148 H1: refetch nền lỗi mà còn danh sách cache thì giữ danh sách + báo "Thử lại". */}
      {stale.isStale && <StaleDataNotice resourceLabel="danh sách buổi học" onRetry={stale.retry} />}

      {isLoading ? (
        <SectionSkeleton kind="cards" label="Đang tải buổi học trực tiếp" />
      ) : failed ? (
        // Q9-STU-02: cùng khuôn QueryState + "Thử lại" như các trang khác.
        <QueryState isError error={failed.error} onRetry={() => failed.refetch()}>
          {null}
        </QueryState>
      ) : isEmpty ? (
        <div className="rounded-lg border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          Chưa có buổi học trực tiếp nào cho các lớp của bạn.
        </div>
      ) : (
        <div className="space-y-4">
          <ScrollFadeStrip className="-mx-1">
            <Tabs value={tab} onValueChange={selectTab} className="w-max min-w-full px-1 pb-1">
              <TabsList className="w-max justify-start">
                <TabsTrigger value="upcoming" className="min-h-11 sm:min-h-0">
                  Sắp diễn ra ({Math.max(upcomingQuery.total, upcoming.length)})
                </TabsTrigger>
                <TabsTrigger value="past" className="min-h-11 sm:min-h-0">
                  Đã kết thúc ({Math.max(pastQuery.total, past.length)})
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </ScrollFadeStrip>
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
          {/* Tab "Đã kết thúc" có thể rất dài: nói rõ đã tải bao nhiêu trên tổng và cho tải thêm. */}
          {tab === "past" && (
            <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
              <p data-testid="livestream-loaded-count">
                Đang hiện {pastQuery.sessions.length}/{Math.max(pastQuery.total, pastQuery.sessions.length)} buổi
              </p>
              {active.hasNextPage && (
                <Button variant="outline" onClick={() => void active.fetchNextPage()} isLoading={active.isFetchingNextPage}>
                  Tải thêm buổi
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default function StudentLivestreamPage() {
  return (
    <div className="page-shell page-shell-narrow">
      <PageHeader title="Livestream" description="Các buổi học trực tiếp của những lớp bạn đang tham gia." />
      {/* useSearchParams bắt buộc nằm trong Suspense để `next build` không báo thiếu boundary. */}
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <StudentLivestreamContent />
      </Suspense>
    </div>
  );
}
