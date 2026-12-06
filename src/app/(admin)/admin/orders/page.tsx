"use client";

import { PageSkeleton } from "@/components/ui/page-skeletons";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAdminOrders } from "@/hooks/queries/use-admin-orders";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/services/order.service";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
import { formatVnd } from "@/lib/vnd-format";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { OrderCardList } from "./_components/order-card-list";
import { OrderStatusCell } from "./_components/order-status-cell";
import { STICKY_ACTION_CELL, STICKY_ACTION_HEAD } from "@/app/(admin)/admin/_lib/sticky-action-column";
import { lastPageToClampTo } from "@/app/(admin)/admin/_lib/clamp-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/admin/option-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// ─── Local types ──────────────────────────────────────────────────────────────

type StatusFilter = OrderStatus | "";

const STATUS_LIST: OrderStatus[] = [
  "pending",
  "processing",
  "completed",
  "cancelled",
  "refunded",
  "expired",
];

const STATUS_LABEL = ORDER_STATUS_LABEL;

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...STATUS_LIST.map((s) => ({ value: s, label: STATUS_LABEL[s] })),
];

function parseStatus(value: string | null): StatusFilter {
  return value && (STATUS_LIST as string[]).includes(value) ? (value as OrderStatus) : "";
}

/** Tên các khoá của đơn, nối bằng ", " (ô bảng cắt bớt, đầy đủ nằm ở `title`). */
function courseTitles(order: { items: { course_title: string }[] }): string {
  return order.items.map((i) => i.course_title).join(", ");
}

function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminOrdersPage() {
  // useSearchParams cần Suspense boundary khi Next prerender trang client.
  return (
    <Suspense fallback={<PageSkeleton kind="table" label="Đang tải danh sách" className="p-0 md:p-0" />}>
      <AdminOrdersContent />
    </Suspense>
  );
}

function AdminOrdersContent() {
  // B6 (QA vòng 2 N-13): bộ lọc nằm trên URL (?status=&page=&q=) để F5, quay lại từ trang chi
  // tiết hay gửi link cho người khác vẫn giữ đúng bộ lọc. URL là nguồn sự thật cho status/page.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = parseStatus(searchParams.get("status"));
  const page = parsePage(searchParams.get("page"));
  const urlQuery = searchParams.get("q") ?? "";
  const [search, setSearch] = useState(urlQuery);
  // QA3-14: từ khoá luôn được trim — "  " không được thành ?q=++ và gõ dấu cách cuối không ghi đè ô.
  const keyword = useDebouncedValue(search, 300).trim();

  // Back/Forward đổi ?q= thì ô tìm kiếm phải theo URL (review #34 MINOR). Bỏ qua khi URL vừa được
  // CHÍNH ô này ghi (urlQuery === keyword), nếu không phím gõ sau lúc debounce sẽ bị ghi đè.
  useEffect(() => {
    if (urlQuery !== keyword) setSearch(urlQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery]);
  const limit = 20;

  const updateQuery = (patch: Record<string, string | number | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "" || (key === "page" && value === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const setStatus = (value: StatusFilter) => updateQuery({ status: value, page: null });
  const setPage = (updater: (p: number) => number) => updateQuery({ page: updater(page) });

  // Ô tìm kiếm ghi lên URL sau debounce (không đẩy URL mỗi phím gõ); đổi từ khoá thì về trang 1.
  useEffect(() => {
    if (urlQuery !== keyword) updateQuery({ q: keyword, page: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword]);

  // QA3-01: từ khoá gửi lên server (?q= → mã đơn, email/tên người mua) để tìm trên TOÀN BỘ đơn,
  // không chỉ 20 dòng của trang đang tải. Bỏ trống thì không gửi tham số.
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAdminOrders({
    status: status || undefined,
    q: urlQuery.trim() || undefined,
    page,
    limit,
  });
  const items = data?.items ?? [];

  // QA7-A06: ?page=9999 vượt trang cuối -> trạng thái rỗng che mất thanh phân trang; kéo về trang cuối thật.
  const clampTo = lastPageToClampTo(page, data?.total_pages);
  useEffect(() => {
    if (clampTo !== null) updateQuery({ page: clampTo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clampTo]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Đơn hàng</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Toàn bộ đơn hàng trên hệ thống — xem chi tiết và xử lý hoàn tiền.
        </p>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border bg-card p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo mã đơn, email hoặc tên người mua..."
            aria-label="Tìm đơn hàng"
          />
          <OptionSelect
            value={status}
            aria-label="Lọc theo trạng thái đơn hàng"
            onValueChange={(next) => setStatus(next as StatusFilter)}
            options={STATUS_OPTIONS}
          />
        </div>
      </section>

      <RefetchIndicator active={isPlaceholderData} />
      <QueryState
        hasData={items.length > 0}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={!isLoading && !isError && items.length === 0}
        emptyTitle="Không có đơn hàng nào"
        emptyDescription="Chưa có đơn khớp bộ lọc hiện tại."
        loadingFallback={<TableSkeleton rows={8} columns={6} />}
      >
        <OrderCardList items={items} />
        <section className="hidden overflow-hidden rounded-2xl border bg-card shadow-card sm:block">
          <div className="overflow-auto">
            <Table className="min-w-full text-sm">
              <TableHeader className="bg-muted/50">
                <TableRow className="border-0">
                  <TableHead className="px-3 py-3 2xl:px-4 text-left">Mã đơn</TableHead>
                  <TableHead className="px-3 py-3 2xl:px-4 text-left">Học viên</TableHead>
                  <TableHead className="px-3 py-3 2xl:px-4 text-left">Khoá học</TableHead>
                  <TableHead className="px-3 py-3 2xl:px-4 text-left">Tổng tiền</TableHead>
                  <TableHead className="whitespace-nowrap px-3 py-3 2xl:px-4 text-left">Trạng thái</TableHead>
                  <TableHead className="px-3 py-3 2xl:px-4 text-left">Ngày tạo</TableHead>
                  <TableHead className={`px-3 py-3 2xl:px-4 text-left ${STICKY_ACTION_HEAD}`} />
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {items.map((order) => (
                  <TableRow key={order.id} className="border-0">
                    <TableCell className="max-w-[11rem] truncate px-3 py-3 2xl:px-4 font-medium" title={order.order_number}>
                      {order.order_number}
                    </TableCell>
                    <TableCell className="max-w-[10rem] truncate px-3 py-3 2xl:px-4" title={order.user_email}>
                      {order.user_email}
                    </TableCell>
                    <TableCell
                      className="max-w-[16rem] px-3 py-3 text-muted-foreground dark:text-gray-400 2xl:px-4"
                      title={courseTitles(order) || undefined}
                    >
                      {/* Không dùng `truncate` trên <TableCell>: nowrap đặt bề rộng tối thiểu của cột bằng max-width. Cho chữ
                          xuống dòng và cắt ở 2 dòng trong div (line-clamp không dùng được trên table-cell). */}
                      <div className="line-clamp-2 break-words">{courseTitles(order) || "-"}</div>
                    </TableCell>
                    <TableCell className="px-3 py-3 2xl:px-4 font-medium">{formatVnd(order.total_amount)}</TableCell>
                    <TableCell className="px-3 py-3 2xl:px-4">
                      <OrderStatusCell order={order} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-3 py-3 2xl:px-4 text-muted-foreground">{formatVnDateTime(order.created_at)}</TableCell>
                    <TableCell className={`px-3 py-3 2xl:px-4 ${STICKY_ACTION_CELL}`}>
                      <Button asChild variant="secondary" className="h-7 px-2 text-xs">
                        <Link href={`/admin/orders/${order.id}`}>Chi tiết</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        {/* Pagination */}
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
            <span>
              Trang {data.page}/{data.total_pages} — {data.total_count} đơn
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Trước
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= data.total_pages} onClick={() => setPage((p) => p + 1)}>
                Sau
              </Button>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
