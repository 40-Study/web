"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { QueryState } from "@/components/common/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrgClassCreateDialog } from "@/components/org/org-class-create-dialog";
import { useActiveOrgId, useOrgClasses } from "@/hooks/queries/use-org-area";
import { useOrgHeldPermissions } from "@/hooks/queries/use-org-held-permissions";
import { CLASS_STATUS_LABELS, getClassStatusLabel, getClassStatusVariant } from "@/lib/class-status";
import { cn } from "@/lib/utils";
import { Toggle } from "@/components/ui/toggle";

const PAGE_SIZE = 20;
const STATUS_FILTERS = [{ value: "", label: "Tất cả" }, ...Object.entries(CLASS_STATUS_LABELS).map(([value, label]) => ({ value, label }))];

function OrgClassesList() {
  const orgId = useActiveOrgId();
  const router = useRouter();
  const pathname = usePathname();
  const urlStatus = useSearchParams().get("status") ?? "";
  const [status, setStatus] = useState(urlStatus);
  const [syncedUrlStatus, setSyncedUrlStatus] = useState(urlStatus);
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  // Nút "Tạo lớp" chỉ cho người có ORG_CLASSES_MANAGE ở tổ chức đang chọn (backend vẫn tự kiểm khi tạo).
  const canCreate = useOrgHeldPermissions(orgId).has("ORG_CLASSES_MANAGE");

  // Q6 #132 L7: `?status=` đổi từ NGOÀI chip (Back/Forward, link từ trang tổng quan khi trang đã mở) thì chip và danh sách đi theo URL.
  // Chip bấm vẫn đổi ngay (state cục bộ) rồi mới ghi URL; khi URL tới nơi, giá trị trùng nên không đổi gì.
  if (urlStatus !== syncedUrlStatus) {
    setSyncedUrlStatus(urlStatus);
    setStatus(urlStatus);
    setPage(1);
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(keyword.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword]);

  const { data, isLoading, isError, error, refetch, isFetching } = useOrgClasses(orgId, { keyword: debounced, status, page });
  const classes = data?.classes ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Lớp học{data ? ` (${data.total})` : ""}</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm theo tên lớp"
            aria-label="Tìm lớp học"
            className="w-full sm:w-72"
          />
          {canCreate && (
            <Button type="button" onClick={() => setCreateOpen(true)} className="min-h-[44px] gap-1 sm:min-h-0">
              <Plus className="h-4 w-4" aria-hidden="true" /> Tạo lớp
            </Button>
          )}
        </div>
      </div>
      {canCreate && <OrgClassCreateDialog open={createOpen} onOpenChange={setCreateOpen} orgId={orgId} />}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái">
        {STATUS_FILTERS.map((f) => (
          <Toggle
            key={f.value || "all"}
            pressed={status === f.value}
            onPressedChange={() => {
              setStatus(f.value);
              setPage(1);
              // QA6-A12: chip phải sống qua tải lại và chia sẻ được link (trang tổng quan đã link bằng ?status=).
              router.replace(f.value ? `${pathname}?status=${encodeURIComponent(f.value)}` : pathname, { scroll: false });
            }}
            className="h-auto min-w-0 rounded-full border border-border px-3 py-1 font-normal text-muted-foreground hover:text-foreground data-[state=on]:border-primary-600 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-500/10 dark:data-[state=on]:text-primary-300"
          >
            {f.label}
          </Toggle>
        ))}
      </div>

      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={classes.length === 0}
        emptyTitle={debounced || status ? "Không có lớp phù hợp" : "Tổ chức chưa có lớp nào"}
        emptyDescription={debounced || status ? "Thử đổi bộ lọc hoặc từ khoá." : "Lớp do giảng viên của tổ chức tạo sẽ hiện ở đây."}
      >
        <ul className={cn("divide-y divide-border rounded-2xl border border-border bg-card", isFetching && "opacity-70")}>
          {classes.map((c) => (
            <li key={c.id}>
              <Link href={`/org/classes/${c.id}`} className="flex flex-wrap items-center gap-3 p-4 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {c.student_count}
                    {c.max_students ? ` / ${c.max_students}` : ""} học viên · {c.teacher_count} giảng viên
                  </p>
                </div>
                <Badge variant={getClassStatusVariant(c.status)}>{getClassStatusLabel(c.status)}</Badge>
              </Link>
            </li>
          ))}
        </ul>
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Trước
            </Button>
            <span className="text-sm text-muted-foreground">
              Trang {page} / {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Sau
            </Button>
          </div>
        )}
      </QueryState>
    </div>
  );
}

export default function OrgClassesPage() {
  return (
    <Suspense fallback={null}>
      <OrgClassesList />
    </Suspense>
  );
}
