"use client";

/**
 * Danh sách cuộc thi (contract §7, route `/contests`) — khách, học viên, phụ huynh, giảng viên,
 * admin đều xem được. Backend (#1) chỉ trả cuộc thi PUBLISHED + công khai. Tab "Cuộc thi của tôi"
 * (#2) chỉ hiện với học viên vì chỉ học viên đăng ký được.
 */
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Search, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { useMyContests, usePublicContests } from "@/hooks/queries/use-contests";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { CONTEST_PHASE_LABELS } from "@/lib/contest/contest-format";
import { normalizeRole } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";
import type { ContestPage, ContestSummary, MyParticipation, PublicContestPhase } from "@/types/contest";
import { PUBLIC_CONTEST_PHASES } from "@/types/contest";
import { ContestCard } from "./_components/contest-card";
import { ContestErrorState, ContestLoading } from "./_components/contest-states";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";

type TabValue = "ALL" | PublicContestPhase | "MINE";
const PAGE_SIZE = 12;

/** `?tab=` hợp lệ -> tab; thiếu hoặc rác -> "Tất cả". Tab nằm trên URL để tải lại / Back giữ nguyên (Q6-PG-11). */
function parseTabParam(value: string | null): TabValue {
  if (value === "MINE") return "MINE";
  return PUBLIC_CONTEST_PHASES.find((phase) => phase === value) ?? "ALL";
}

export default function ContestsPage() {
  const { isAuthenticated, activeRole } = useAuthStore();
  const isStudent = isAuthenticated && normalizeRole(activeRole) === "STUDENT";

  const router = useRouter();
  const searchParams = useSearchParams();
  // "Cuộc thi của tôi" chỉ có với học viên: người khác mở link ?tab=MINE thì rơi về "Tất cả".
  const urlTab = parseTabParam(searchParams.get("tab"));
  const tab: TabValue = urlTab === "MINE" && !isStudent ? "ALL" : urlTab;
  // Tab nằm trên URL nhưng trang là state cục bộ: tab đổi từ URL (Back/Forward, link) chứ không qua selectTab thì
  // cũng phải về trang 1, kẻo tab mới mở ở trang 3 rỗng. Trang được gắn với tab đã ghi nó và suy ra ngay khi render
  // (không dùng useEffect) để không gọi API trang cũ của tab mới trước khi reset.
  const [paging, setPaging] = useState<{ tab: TabValue; page: number }>({ tab, page: 1 });
  const page = paging.tab === tab ? paging.page : 1;
  const setPage = (next: number) => setPaging({ tab, page: next });
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search.trim(), 400);

  const isMine = tab === "MINE";
  const publicQuery = usePublicContests({
    phase: tab === "ALL" || tab === "MINE" ? undefined : tab,
    q: debouncedSearch || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const mineQuery = useMyContests({ page, limit: PAGE_SIZE }, isMine && isStudent);
  const query = isMine ? mineQuery : publicQuery;

  const tabs: { value: TabValue; label: string }[] = [
    { value: "ALL", label: "Tất cả" },
    ...PUBLIC_CONTEST_PHASES.map((p) => ({ value: p as TabValue, label: CONTEST_PHASE_LABELS[p] })),
    ...(isStudent ? [{ value: "MINE" as TabValue, label: "Cuộc thi của tôi" }] : []),
  ];

  const selectTab = (value: TabValue) => {
    setPage(1);
    router.replace(value === "ALL" ? "/contests" : `/contests?tab=${value}`, { scroll: false });
  };

  return (
    <div className="page-container space-y-5 py-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <Trophy className="h-6 w-6 text-amber-500" aria-hidden="true" />
          Cuộc thi
        </h1>
        <p className="text-sm text-muted-foreground">Thi trắc nghiệm có giờ, xếp hạng và nhận chứng nhận, voucher.</p>
      </header>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={tab} onValueChange={(value) => selectTab(value as TabValue)} className="w-auto min-w-0">
          <TabsList
            aria-label="Lọc theo trạng thái"
            className="-mx-4 h-auto w-auto justify-start gap-1.5 overflow-x-auto rounded-none bg-transparent px-4 pb-1 pt-0 md:mx-0 md:px-0"
          >
            {tabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="shrink-0 border border-border bg-card text-foreground hover:bg-muted/50 data-[state=active]:border-primary-600 data-[state=active]:bg-primary-600 data-[state=active]:text-white data-[state=active]:shadow-none"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {!isMine && (
          <Label className="relative block w-full md:w-72">
            <span className="sr-only">Tìm cuộc thi</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo tên cuộc thi…"
              className="pl-9"
            />
          </Label>
        )}
      </div>

      <ContestListBody
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        data={query.data}
        isMine={isMine}
        hasFilter={!!debouncedSearch || tab !== "ALL"}
      />

      {query.data && query.data.total_pages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label="Phân trang">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" />
            Trước
          </Button>
          <span className="text-sm text-muted-foreground">
            Trang {query.data.page}/{query.data.total_pages}
          </span>
          <Button variant="outline" size="sm" disabled={page >= query.data.total_pages} onClick={() => setPage(page + 1)}>
            Sau
            <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}

type ListItem = ContestSummary & { my_participation?: MyParticipation | null };

function ContestListBody({
  isLoading,
  error,
  onRetry,
  data,
  isMine,
  hasFilter,
}: {
  isLoading: boolean;
  error: unknown;
  onRetry: () => unknown;
  data: ContestPage<ListItem> | undefined;
  isMine: boolean;
  hasFilter: boolean;
}) {
  if (isLoading) return <ContestLoading kind="cards" label="Đang tải danh sách cuộc thi…" />;
  // Q10-PG-01: lỗi refetch nền khi đã có danh sách cache → giữ danh sách + thông báo "Thử lại", không thay cả danh sách.
  const hasItems = !!data && data.items.length > 0;
  if (error && !hasItems) return <ContestErrorState error={error} onRetry={onRetry} title="Không tải được danh sách cuộc thi" backHref="/" backLabel="Về trang chủ" />;
  if (!data || data.items.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title={isMine ? "Bạn chưa đăng ký cuộc thi nào" : hasFilter ? "Không có cuộc thi phù hợp" : "Chưa có cuộc thi nào"}
        description={isMine ? "Chọn một cuộc thi ở tab Tất cả để đăng ký." : hasFilter ? "Thử đổi bộ lọc hoặc từ khoá tìm kiếm." : "Các cuộc thi mới sẽ hiện ở đây khi được công bố."}
      />
    );
  }
  return (
    <>
      {error ? <StaleDataNotice onRetry={onRetry} /> : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((c) => (
          <ContestCard key={c.id} contest={c} participation={c.my_participation ?? null} />
        ))}
      </div>
    </>
  );
}
