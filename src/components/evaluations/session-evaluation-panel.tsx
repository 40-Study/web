"use client";

import { useEffect, useState } from "react";
import { ChevronRight, MessageSquareText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SectionSkeleton } from "@/components/ui/page-skeletons";
import { ChildSectionError } from "@/components/parent/child-section-error";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { SessionEvaluationDetailView } from "@/components/evaluations/session-evaluation-detail";
import { useSessionEvaluation, useSessionEvaluations } from "@/hooks/queries/use-session-evaluations";
import { BAND_BADGE, BAND_LABEL, SOURCE_LABEL, evaluationIdFromSearch } from "@/lib/session-evaluation-display";
import { formatVnDateTime } from "@/lib/vn-datetime";
import type { SessionEvaluationItem, SessionEvaluationScope } from "@/services/session-evaluation.service";

const PAGE_SIZE = 10;

function EvaluationRow({ item, onOpen }: { item: SessionEvaluationItem; onOpen: (id: string) => void }) {
  return (
    <li>
      <Button
        type="button"
        variant="ghost"
        onClick={() => onOpen(item.id)}
        aria-label={`Xem nhận xét: ${item.session_title}`}
        className="h-auto w-full items-start justify-between gap-3 whitespace-normal rounded-2xl border border-border bg-card p-4 text-left"
      >
        <span className="min-w-0 space-y-1">
          <span className="block truncate font-medium text-foreground">{item.session_title}</span>
          <span className="block text-xs text-muted-foreground">
            {[item.context_title, SOURCE_LABEL[item.source_type], formatVnDateTime(item.session_started_at)].filter(Boolean).join(" · ")}
          </span>
          {item.headline && <span className="line-clamp-2 block text-sm font-normal text-muted-foreground">{item.headline}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-lg font-semibold text-foreground">{item.overall_score}</span>
          <Badge variant={BAND_BADGE[item.performance_band] ?? "default"}>{BAND_LABEL[item.performance_band] ?? item.performance_band}</Badge>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </span>
      </Button>
    </li>
  );
}

/**
 * Danh sách nhận xét sau buổi học + hộp thoại chi tiết. Dùng cho học viên (/my-evaluations) và tab "Nhận xét" của con.
 * `?evaluation=<id>` (đích của thông báo "đã có nhận xét buổi học") mở sẵn chi tiết nhận xét đó.
 */
export function SessionEvaluationPanel({ scope, emptyText }: { scope: SessionEvaluationScope; emptyText: string }) {
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useSessionEvaluations(scope, page, PAGE_SIZE);
  const detail = useSessionEvaluation(scope, openId);

  useEffect(() => {
    setOpenId(evaluationIdFromSearch(window.location.search));
  }, []);

  const select = (id: string | null) => {
    setOpenId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("evaluation", id);
    else url.searchParams.delete("evaluation");
    window.history.replaceState(null, "", url);
  };

  const items = list.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-4">
      {list.isLoading ? (
        <SectionSkeleton kind="list" label="Đang tải nhận xét" />
      ) : list.isError && items.length === 0 ? (
        <ChildSectionError label="nhận xét sau buổi học" onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-muted-foreground">
          <MessageSquareText className="h-8 w-8" aria-hidden="true" />
          <p>{emptyText}</p>
        </div>
      ) : (
        <>
          {list.isError && <StaleDataNotice onRetry={() => list.refetch()} />}
          <ul className="space-y-3">
            {items.map((item) => (
              <EvaluationRow key={item.id} item={item} onOpen={select} />
            ))}
          </ul>
          {totalPages > 1 && (
            <nav aria-label="Phân trang nhận xét" className="flex items-center justify-center gap-3 text-sm">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Trước
              </Button>
              <span className="text-muted-foreground">
                Trang {page}/{totalPages}
              </span>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Sau
              </Button>
            </nav>
          )}
        </>
      )}

      <Dialog open={!!openId} onOpenChange={(open) => !open && select(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail.data?.session_title ?? "Nhận xét sau buổi học"}</DialogTitle>
            <DialogDescription>Nhận xét hiệu suất sau buổi học, tạo khi buổi học kết thúc.</DialogDescription>
          </DialogHeader>
          {detail.isLoading ? (
            <SectionSkeleton kind="list" label="Đang tải nhận xét" />
          ) : detail.data ? (
            <SessionEvaluationDetailView detail={detail.data} scope={scope} />
          ) : (
            <ChildSectionError label="nhận xét này" onRetry={() => detail.refetch()} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
