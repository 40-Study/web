"use client";

import { TableSkeleton } from "@/components/ui/page-skeletons";
import { Fragment, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuditLogActions, useAuditLogs } from "@/hooks/queries/use-audit-logs";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { auditActionLabel, type AuditLogScope } from "@/services/audit-log.service";
import { auditContextText, auditTargetText } from "@/lib/audit-log-target";
import { QueryState } from "@/components/common/query-state";
import { isUuid } from "@/lib/uuid";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { lastPageToClampTo } from "@/lib/clamp-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/admin/option-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Bảng nhật ký hoạt động dùng chung cho /admin/audit-logs (toàn hệ thống) và /org/audit-logs (một tổ chức, GD0 W0b).
 * Trang gọi tự bọc Suspense (useSearchParams) và tự lo cổng quyền; component chỉ nhận nguồn (`scope`) và câu chữ.
 */
export interface AuditLogViewProps {
  scope: AuditLogScope;
  title: string;
  description: string;
  /** Mô tả trạng thái rỗng khi không có dòng nào khớp bộ lọc. */
  emptyDescription: string;
  /** Đổi lỗi API thành thứ QueryState hiển thị (vd câu tiếng Việt theo mã 400/403). Không truyền: dùng nguyên lỗi. */
  describeError?: (error: unknown) => unknown;
  /** true: khối bộ lọc không phải thẻ (màn chỉ còn một thẻ là bảng). Mặc định giữ giao diện trang quản trị. */
  plainFilters?: boolean;
}

const PAGE_SIZE = 20;
// Tiêu đề cột; ô tương ứng mang cùng chuỗi ở `data-label` để dưới `sm` (thẻ xếp dọc) vẫn có nhãn.
const COL = {
  time: "Thời gian",
  actor: "Người thao tác",
  action: "Hành động",
  target: "Đối tượng",
  result: "Kết quả",
  ip: "IP",
} as const;
const HEADERS = [...Object.values(COL), ""];
// ADM-L9: bảng 7 cột ở 390px phải cuộn ngang và cột "Hành động" bị cắt/rớt nhiều dòng. Dưới `sm` mỗi dòng thành
// một thẻ xếp dọc (nhãn trái, giá trị phải, không cuộn ngang); từ `sm` trở lên là bảng như cũ.
const ACTION_COLUMN_CLASS = "sm:min-w-[10rem]";
const CELL_CLASS =
  "flex items-start justify-between gap-4 px-4 py-1.5 text-right before:shrink-0 before:text-left before:font-medium before:text-muted-foreground before:content-[attr(data-label)] sm:table-cell sm:py-3 sm:text-left sm:before:hidden";
const DATE_RANGE_ERROR = "Từ ngày phải trước hoặc cùng ngày với Đến ngày.";

function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function AuditLogView({
  scope,
  title,
  description,
  emptyDescription,
  describeError,
  plainFilters = false,
}: AuditLogViewProps) {
  // Bộ lọc nằm trên URL (?action=&actor_id=&from=&to=&page=) để F5/quay lại/gửi link vẫn giữ đúng
  // bộ lọc — cùng cách trang Đơn hàng. URL là nguồn sự thật; ô actor_id ghi lên URL sau debounce.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const action = searchParams.get("action") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const urlActor = searchParams.get("actor_id") ?? "";
  const page = parsePage(searchParams.get("page"));

  const [actorDraft, setActorDraft] = useState(urlActor);
  const debouncedActor = useDebouncedValue(actorDraft.trim(), 400);
  const [expanded, setExpanded] = useState<string | null>(null);

  // Query MỚI NHẤT đã gửi đi. Dựng từ `searchParams` của lần render trước thì hai thay đổi liên tiếp (chọn Từ
  // ngày rồi Đến ngày trước khi kịp render lại) ghi đè nhau và mất Từ ngày (ADM-L8). Ref được đồng bộ lại
  // theo URL mỗi khi URL thực sự đổi (Back/Forward, link chia sẻ).
  const latestQuery = useRef(searchParams.toString());
  useEffect(() => {
    latestQuery.current = searchParams.toString();
  }, [searchParams]);

  const updateQuery = (patch: Record<string, string | number | null>) => {
    const next = new URLSearchParams(latestQuery.current);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "" || (key === "page" && value === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    latestQuery.current = qs;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Back/Forward đổi ?actor_id= thì ô nhập theo URL; bỏ qua khi URL vừa do chính ô này ghi.
  useEffect(() => {
    if (urlActor !== debouncedActor) setActorDraft(urlActor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlActor]);
  // Backend trả 400 INVALID_FILTER cho actor_id không phải UUID (L7): chỉ ghi lên URL khi ô trống (bỏ lọc) hoặc
  // đã là UUID đầy đủ — giá trị gõ dở không được tới URL/API. URL vẫn giữ giá trị hợp lệ gần nhất.
  const actorFilterShouldSync = debouncedActor === "" || isUuid(debouncedActor);
  useEffect(() => {
    if (urlActor !== debouncedActor && actorFilterShouldSync) updateQuery({ actor_id: debouncedActor, page: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedActor]);

  // Khoảng ngày ngược (Từ > Đến): nói rõ cho admin thay vì trả bảng rỗng "không có thao tác" (ADM-L8).
  const dateRangeError = from && to && from > to ? DATE_RANGE_ERROR : null;
  const maskOutsiders = scope.kind === "org";
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAuditLogs(
    {
      page,
      page_size: PAGE_SIZE,
      action,
      // Link chia sẻ có actor_id sai dạng cũng không được gửi đi (sẽ 400).
      actor_id: isUuid(urlActor) ? urlActor : "",
      from,
      to,
    },
    { enabled: !dateRangeError, scope }
  );
  const { data: actions = [] } = useAuditLogActions(scope);
  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  // QA7-A06: ?page=9999 vượt trang cuối -> trạng thái rỗng che mất thanh phân trang; kéo về trang cuối thật.
  // Bỏ qua khi `data` còn là dữ liệu giữ lại từ khoá truy vấn trước (keepPreviousData): total_pages đó không thuộc URL này.
  const clampTo = lastPageToClampTo(
    page,
    !isPlaceholderData && data && data.page_size > 0 ? Math.ceil(data.total / data.page_size) : undefined
  );
  useEffect(() => {
    if (clampTo !== null) updateQuery({ page: clampTo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clampTo]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <section className={plainFilters ? undefined : "rounded-2xl border bg-card p-4 shadow-card"}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <OptionSelect
            aria-label="Lọc theo hành động"
            value={action}
            onValueChange={(next) => updateQuery({ action: next, page: null })}
            options={[
              { value: "", label: "Tất cả hành động" },
              ...actions.map((code) => ({ value: code, label: auditActionLabel(code) })),
            ]}
          />
          <Input
            aria-label="Lọc theo ID người thao tác"
            value={actorDraft}
            onChange={(e) => setActorDraft(e.target.value)}
            placeholder="ID người thao tác (UUID)..."
            aria-invalid={!actorFilterShouldSync}
            aria-describedby={actorFilterShouldSync ? undefined : "actor-id-hint"}
          />
          <Input
            type="date"
            aria-label="Từ ngày"
            value={from}
            max={to || undefined}
            onChange={(e) => updateQuery({ from: e.target.value, page: null })}
          />
          <Input
            type="date"
            aria-label="Đến ngày"
            value={to}
            min={from || undefined}
            onChange={(e) => updateQuery({ to: e.target.value, page: null })}
          />
        </div>
        {dateRangeError && (
          <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">
            {dateRangeError}
          </p>
        )}
        {!actorFilterShouldSync && (
          <p id="actor-id-hint" className="mt-2 text-xs text-amber-700 dark:text-amber-400">
            ID người thao tác phải là UUID đầy đủ (36 ký tự, dạng 3f2a9c1e-7b4d-4e0a-9d51-0c8f6a2b1e34) mới lọc được.
          </p>
        )}
      </section>

      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        loadingFallback={<TableSkeleton rows={8} columns={5} />}
        isError={isError}
        error={error && describeError ? describeError(error) : error}
        onRetry={() => refetch()}
        isEmpty={!!dateRangeError || (!isLoading && items.length === 0)}
        emptyTitle={dateRangeError ? "Khoảng ngày chưa hợp lệ" : "Chưa có nhật ký hoạt động nào"}
        emptyDescription={
          dateRangeError
            ? "Sửa Từ ngày / Đến ngày để xem nhật ký."
            : emptyDescription
        }
      >
        {/* overflow-x-auto để bảng nhiều cột cuộn ngang được trên mobile (H-11) */}
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
          <Table className="block w-full divide-y sm:table sm:min-w-full divide-border text-sm">
            <TableHeader className="hidden bg-muted/50 sm:table-header-group">
              <TableRow className="border-0">
                {HEADERS.map((h) => (
                  <TableHead
                    key={h || "expand"}
                    className={`px-4 py-3 text-left font-medium text-muted-foreground ${h === COL.action ? ACTION_COLUMN_CLASS : ""}`}
                  >
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody className="block divide-y divide-border sm:table-row-group">
              {items.map((log) => (
                <Fragment key={log.id}>
                  <TableRow className="block py-2 sm:table-row sm:py-0 border-0">
                    <TableCell data-label={COL.time} className={`${CELL_CLASS} whitespace-nowrap text-muted-foreground`}>
                      {formatVnDateTime(log.created_at)}
                    </TableCell>
                    <TableCell data-label={COL.actor} className={CELL_CLASS}>
                      {log.actor ? (
                        <div>
                          <p className="font-medium text-foreground">{log.actor.name}</p>
                          {/* Nhật ký tổ chức che người ngoài tổ chức: email rỗng (hoặc actor_masked) thì không dựng dòng trống. */}
                          {log.actor.email && !(maskOutsiders && log.actor_masked) && (
                            <p className="text-xs text-muted-foreground">{log.actor.email}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground dark:text-gray-400">Tài khoản không còn</span>
                      )}
                    </TableCell>
                    <TableCell data-label={COL.action} className={`${CELL_CLASS} text-foreground ${ACTION_COLUMN_CLASS}`}>
                      {auditActionLabel(log.action)}
                    </TableCell>
                    <TableCell data-label={COL.target} className={`${CELL_CLASS} min-w-0 max-w-xs break-words [overflow-wrap:anywhere] text-muted-foreground dark:text-gray-300`}>
                      <div>
                        <p>{auditTargetText(log, { maskOutsiders })}</p>
                        {auditContextText(log) && <p className="text-xs text-muted-foreground">{auditContextText(log)}</p>}
                      </div>
                    </TableCell>
                    <TableCell data-label={COL.result} className={CELL_CLASS}>
                      <Badge variant="success">{log.status_code}</Badge>
                    </TableCell>
                    <TableCell data-label={COL.ip} className={`${CELL_CLASS} text-muted-foreground`}>
                      {maskOutsiders && log.actor_masked ? "—" : (log.ip ?? "—")}
                    </TableCell>
                    <TableCell className={CELL_CLASS}>
                      {log.metadata && (
                        <Button
                          type="button"
                          variant="secondary"
                          aria-expanded={expanded === log.id}
                          onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                          className="ml-auto h-7 px-2 text-xs sm:ml-0"
                        >
                          {expanded === log.id ? "Ẩn chi tiết" : "Chi tiết"}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                  {log.metadata && expanded === log.id && (
                    <TableRow className="block sm:table-row border-0">
                      <TableCell colSpan={7} className="block bg-muted/50 px-4 py-3 sm:table-cell">
                        <pre className="overflow-x-auto text-xs text-foreground">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
            <span>
              Trang {page}/{totalPages} — {data?.total} thao tác
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => updateQuery({ page: page - 1 })}>
                Trước
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => updateQuery({ page: page + 1 })}>
                Sau
              </Button>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
