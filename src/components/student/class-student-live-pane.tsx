"use client";

import Link from "next/link";
import { Radio } from "lucide-react";
import { QueryState } from "@/components/common/query-state";
import { buttonVariants } from "@/components/ui/button";
import { ClassLiveRecordings, sessionTimeLabel } from "@/components/meet/class-live-recordings";
import { useLiveSessions } from "@/hooks/queries/use-live-sessions";
import { cn } from "@/lib/utils";
import { classActiveLives } from "./class-student-model";

/** Cỡ trang đủ cho buổi live chưa kết thúc của một lớp (buổi đã kết thúc tải theo trang ở khối bản ghi). */
const CLASS_LIVE_PAGE_SIZE = 50;

/** Buổi live của MỘT lớp: backend lọc theo `class_id` (`GET /livestream?class_id=`), không tải mọi lớp rồi lọc ở web. */
export function useClassLiveSessions(classId: string) {
  return useLiveSessions({ class_id: classId, page_size: CLASS_LIVE_PAGE_SIZE });
}

/**
 * Buổi live của lớp: đang diễn ra ("Vào lớp live") và sắp tới, rồi bản ghi các buổi đã kết thúc (dùng lại khối bản ghi
 * của trang lớp giảng viên, cùng API `/livestream?class_id=` mà học viên được gọi).
 */
export function ClassStudentLivePane({ classId }: { classId: string }) {
  const live = useClassLiveSessions(classId);
  const sessions = classActiveLives(live.data?.sessions ?? [], classId);

  return (
    <div className="space-y-6">
      <section className="space-y-2" aria-labelledby="class-live-now">
        <h3 id="class-live-now" className="text-sm font-semibold text-foreground">
          Đang diễn ra và sắp tới
        </h3>
        <QueryState
          isLoading={live.isLoading}
          isError={live.isError}
          hasData={live.data !== undefined}
          onRetry={() => live.refetch()}
          isEmpty={sessions.length === 0}
          emptyTitle="Chưa có buổi live sắp tới."
          emptyDescription="Giảng viên tạo buổi live thì buổi sẽ hiện ở đây."
        >
          <ul className="divide-y rounded-xl border bg-card">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                <Radio className={cn("h-4 w-4 shrink-0", s.status === "live" ? "text-red-600" : "text-muted-foreground")} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 break-words text-sm font-medium text-foreground">{s.title}</p>
                  <p className="text-xs text-muted-foreground">{s.status === "live" ? "Đang diễn ra" : sessionTimeLabel(s)}</p>
                </div>
                {s.status === "live" && (
                  <Link
                    href={`/rooms/${encodeURIComponent(s.id)}`}
                    className={cn(buttonVariants({ size: "sm" }), "min-h-[44px] sm:min-h-0")}
                  >
                    Vào lớp live
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </QueryState>
      </section>
      {/* Có tiêu đề "Bản ghi buổi live" riêng; lớp chưa có buổi nào kết thúc thì khối tự ẩn. */}
      <ClassLiveRecordings classId={classId} />
    </div>
  );
}
