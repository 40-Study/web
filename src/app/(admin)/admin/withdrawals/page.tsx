"use client";

/**
 * /admin/withdrawals — Phase 4: quản lý yêu cầu rút tiền giảng viên.
 * Endpoints + envelope: xem withdrawal-contract.md (SSOT chung backend + web).
 */

import { PageSkeleton } from "@/components/ui/page-skeletons";
import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import {
  useAdminWithdrawals,
  useAdminNegativeBalances,
  useAdminApproveWithdrawal,
  useAdminRejectWithdrawal,
  useAdminMarkWithdrawalCompleted,
} from "@/hooks/queries/use-wallet";
import { Can } from "@/components/guards";
import { PERMISSIONS } from "@/lib/permissions";
import { QueryState } from "@/components/common/query-state";
import { TableSkeleton } from "@/components/ui/page-skeletons";
import { RefetchIndicator } from "@/components/common/refetch-indicator";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatWithdrawalAmount,
  getWithdrawalStatusLabel,
  getWithdrawalStatusVariant,
  WITHDRAWAL_STATUS_LABELS,
} from "@/lib/withdrawal-format";
import type { AdminWithdrawalItem, WithdrawalStatus } from "@/services/wallet.service";
import { ACTION_BUTTON_GROUP, STICKY_ACTION_CELL, STICKY_ACTION_HEAD, HIDDEN_BELOW_SM, MOBILE_SUMMARY } from "@/app/(admin)/admin/_lib/sticky-action-column";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const LIMIT = 20;
// Lấy từ bảng nhãn (Record<WithdrawalStatus, …> bắt buộc đủ mọi trạng thái): danh sách cứng cũ thiếu
// "cancelled" nên admin không lọc được yêu cầu giảng viên đã tự huỷ (review PR #79).
const STATUS_LIST = Object.keys(WITHDRAWAL_STATUS_LABELS) as WithdrawalStatus[];
const REASON_MAX_LEN = 500;

/** A8: đọc ?teacher= (uuid) — giá trị không phải UUID coi như không có để khỏi gửi rác lên API. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parseTeacherParam(raw: string | null): string | null {
  return raw && UUID_RE.test(raw) ? raw : null;
}

function parseStatusParam(raw: string | null): WithdrawalStatus | "" {
  return raw && (STATUS_LIST as string[]).includes(raw) ? (raw as WithdrawalStatus) : "";
}

function parsePageParam(raw: string | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

// QA-C-12: cùng định dạng ngày giờ VN với các màn admin khác (không giây).
const formatDate = (iso: string | null) => formatVnDateTime(iso);

function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

export default function AdminWithdrawalsPage() {
  // useSearchParams cần Suspense khi Next prerender trang client (cùng khuôn /admin/orders).
  return (
    <Suspense fallback={<PageSkeleton kind="table" label="Đang tải danh sách" className="p-0 md:p-0" />}>
      <AdminWithdrawalsContent />
    </Suspense>
  );
}

function AdminWithdrawalsContent() {
  // A8 (QA 261008): trước đây bộ lọc trạng thái / giảng viên / trang là useState cục bộ nên F5 hay
  // nút Back đều mất. Nay URL là nguồn sự thật (?status=&teacher=&page=) — bấm tên giảng viên, đổi
  // trạng thái hay lật trang đều ghi lên URL; mở lại link giữ nguyên bộ lọc.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = parseStatusParam(searchParams.get("status"));
  const teacherId = parseTeacherParam(searchParams.get("teacher"));
  const page = parsePageParam(searchParams.get("page"));

  const updateQuery = (patch: Record<string, string | number | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "" || (key === "page" && value === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const setStatus = (value: WithdrawalStatus | "") => updateQuery({ status: value, page: null });
  const setTeacherId = (id: string | null) => updateQuery({ teacher: id, page: null });
  const setPage = (updater: (p: number) => number) => updateQuery({ page: updater(page) });

  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAdminWithdrawals({
    status: status || undefined,
    teacher_id: teacherId ?? undefined,
    page,
    limit: LIMIT,
  });
  const { data: negativeBalances, isError: isNegativeError } = useAdminNegativeBalances();

  const approveMutation = useAdminApproveWithdrawal();
  const rejectMutation = useAdminRejectWithdrawal();
  const completeMutation = useAdminMarkWithdrawalCompleted();

  const [approveTarget, setApproveTarget] = useState<AdminWithdrawalItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminWithdrawalItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [completeTarget, setCompleteTarget] = useState<AdminWithdrawalItem | null>(null);
  const [transactionIdInput, setTransactionIdInput] = useState("");

  const items = data?.items ?? [];
  const totalPages = data?.total_pages ?? 1;

  // Nhãn bộ lọc giảng viên lấy từ chính dòng đang hiển thị (URL chỉ mang id) — có thể vắng nếu
  // giảng viên đó không còn dòng nào trong trang hiện tại, khi đó UI chỉ hiện mã rút gọn.
  const teacherFilterLabel = teacherId
    ? items.find((w) => w.teacher_id === teacherId)?.teacher_name ||
      items.find((w) => w.teacher_id === teacherId)?.teacher_email ||
      null
    : null;

  function closeReject() {
    setRejectTarget(null);
    setRejectReason("");
  }

  function closeComplete() {
    setCompleteTarget(null);
    setTransactionIdInput("");
  }

  function confirmApprove() {
    if (!approveTarget) return;
    approveMutation.mutate(approveTarget.id, { onSuccess: () => setApproveTarget(null) });
  }

  function confirmReject() {
    if (!rejectTarget || !rejectReason.trim()) return;
    rejectMutation.mutate(
      { id: rejectTarget.id, reason: rejectReason.trim() },
      { onSuccess: closeReject },
    );
  }

  function confirmComplete() {
    if (!completeTarget || !transactionIdInput.trim()) return;
    completeMutation.mutate(
      { id: completeTarget.id, transactionId: transactionIdInput.trim() },
      { onSuccess: closeComplete },
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Rút tiền giảng viên</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Duyệt, từ chối, và xác nhận đã chuyển khoản cho các yêu cầu rút tiền của giảng viên.
        </p>
      </div>

      {isNegativeError && (
        <p className="text-sm text-red-600 dark:text-red-400">
          Không tải được danh sách giảng viên có số dư âm — kiểm tra lại cột &quot;Số dư hiện tại&quot; trước khi duyệt.
        </p>
      )}

      {/* Banner cảnh báo giáo viên có số dư âm */}
      {negativeBalances && negativeBalances.length > 0 && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4" />
            {negativeBalances.length} giảng viên đang có số dư âm (do hoàn tiền sau khi đã rút)
          </div>
          <ul className="mt-2 space-y-1">
            {negativeBalances.map((t) => (
              <li key={t.teacher_id}>
                {t.teacher_name || t.teacher_email} ({t.teacher_email}) —{" "}
                <strong>{formatWithdrawalAmount(t.available_balance)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Filters */}
      <section className="rounded-2xl border bg-card p-4 shadow-card">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            value={status || "ALL"}
            onValueChange={(v) => setStatus(v === "ALL" ? "" : (v as WithdrawalStatus))}
          >
            <SelectTrigger>
              <SelectValue placeholder="Trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
              {STATUS_LIST.map((s) => (
                <SelectItem key={s} value={s}>
                  {getWithdrawalStatusLabel(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center text-sm text-muted-foreground">
            {teacherId ? (
              <span className="flex items-center gap-2">
                Giảng viên: <strong>{teacherFilterLabel ?? shortId(teacherId)}</strong>
                <Button size="sm" variant="outline" onClick={() => setTeacherId(null)}>
                  Bỏ lọc
                </Button>
              </span>
            ) : (
              "Bấm tên giảng viên trong bảng để lọc theo giảng viên đó."
            )}
          </div>
        </div>
      </section>

      <RefetchIndicator active={isPlaceholderData} />
      <QueryState
        hasData={data !== undefined}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        isEmpty={!isLoading && items.length === 0}
        emptyTitle="Không có yêu cầu rút tiền nào"
        emptyDescription="Chưa có yêu cầu khớp bộ lọc hiện tại."
        loadingFallback={<TableSkeleton rows={8} columns={6} />}
      >
        <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className="overflow-auto">
            <Table className="min-w-full text-sm">
              <TableHeader className="bg-muted/50">
                <TableRow className="border-0">
                  <TableHead className="px-4 py-3 text-left">Giảng viên</TableHead>
                  <TableHead className={`px-4 py-3 text-left ${HIDDEN_BELOW_SM}`}>Số tiền</TableHead>
                  <TableHead className="px-4 py-3 text-left">Ngân hàng</TableHead>
                  <TableHead className={`px-4 py-3 text-left ${HIDDEN_BELOW_SM}`}>Trạng thái</TableHead>
                  <TableHead className="px-4 py-3 text-left">Ngày tạo</TableHead>
                  <TableHead className="px-4 py-3 text-left">Số dư hiện tại</TableHead>
                  <TableHead className={`px-4 py-3 text-left ${STICKY_ACTION_HEAD}`}>Hành động</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {items.map((w) => {
                  const teacherBalance = Number(w.teacher_available_balance);
                  const isNegative = teacherBalance < 0;
                  return (
                    <TableRow key={w.id} className="border-0">
                      <TableCell className="px-4 py-3">
                        <Button
                          type="button"
                          variant="link"
                          className="h-auto whitespace-normal p-0 text-left text-sm font-medium text-foreground hover:underline dark:text-foreground"
                          title="Lọc theo giảng viên này"
                          onClick={() => setTeacherId(w.teacher_id)}
                        >
                          {w.teacher_name || w.teacher_email}
                        </Button>
                        <div className="block max-w-[14rem] truncate text-xs text-muted-foreground dark:text-gray-400" title={w.teacher_email}>{w.teacher_email}</div>
                        <div className={MOBILE_SUMMARY} data-testid="withdrawal-mobile-summary">
                          <span className="font-medium text-foreground dark:text-gray-100">{formatWithdrawalAmount(w.amount)}</span>
                          <Badge variant={getWithdrawalStatusVariant(w.status)}>{getWithdrawalStatusLabel(w.status)}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className={`px-4 py-3 font-medium ${HIDDEN_BELOW_SM}`}>{formatWithdrawalAmount(w.amount)}</TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground dark:text-gray-400">
                        {w.bank_name ? (
                          <>
                            <div>{w.bank_name}</div>
                            <div className="text-xs">
                              {/* QA8-A12: chỉ nối dấu gạch khi cả hai vế có chữ (tên chủ tài khoản có thể trống). */}
                              {[w.bank_account_number, w.bank_account_name]
                                .map((part) => part?.trim())
                                .filter(Boolean)
                                .join(" — ")}
                            </div>
                          </>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell className={`px-4 py-3 ${HIDDEN_BELOW_SM}`}>
                        <Badge variant={getWithdrawalStatusVariant(w.status)}>
                          {getWithdrawalStatusLabel(w.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-muted-foreground">{formatDate(w.created_at)}</TableCell>
                      <TableCell className="px-4 py-3">
                        <span
                          className={
                            isNegative
                              ? "flex items-center gap-1 font-medium text-red-600 dark:text-red-400"
                              : "text-muted-foreground"
                          }
                        >
                          {isNegative && <AlertTriangle className="h-3.5 w-3.5" />}
                          {formatWithdrawalAmount(w.teacher_available_balance)}
                        </span>
                      </TableCell>
                      <TableCell className={`px-4 py-3 ${STICKY_ACTION_CELL}`}>
                        <Can permission={PERMISSIONS.WALLET_WITHDRAWALS_MANAGE}>
                          <div className={ACTION_BUTTON_GROUP}>
                            {w.status === "pending" && (
                              <>
                                <Button size="sm" onClick={() => setApproveTarget(w)}>
                                  Duyệt
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructiveGhost"
                                  onClick={() => setRejectTarget(w)}
                                >
                                  Từ chối
                                </Button>
                              </>
                            )}
                            {w.status === "approved" && (
                              // QA-C-21: ở 390px cột hành động ghim hẹp (~8.5rem); cho chữ xuống dòng thay vì tràn khỏi nút.
                              <Button size="sm" className="h-auto whitespace-normal py-1.5 leading-tight" onClick={() => setCompleteTarget(w)}>
                                Đánh dấu đã chuyển
                              </Button>
                            )}
                          </div>
                        </Can>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>

        {/* Pagination */}
        {data && data.total_pages > 1 && (
          <div className="flex items-center justify-between px-1 text-sm text-muted-foreground">
            <span>
              Trang {data.page}/{data.total_pages} — {data.total_count} yêu cầu
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                aria-label="Trang trước"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label="Trang sau"
                disabled={page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </QueryState>

      {/* Dialog duyệt — xác nhận ngắn */}
      <Dialog open={!!approveTarget} onOpenChange={(open) => !open && setApproveTarget(null)}>
        <DialogContent>
          <DialogTitle>Duyệt yêu cầu rút tiền?</DialogTitle>
          <DialogDescription>
            Giảng viên <strong>{approveTarget?.teacher_name || approveTarget?.teacher_email}</strong>{" "}
            — số tiền <strong>{approveTarget ? formatWithdrawalAmount(approveTarget.amount) : ""}</strong>.
            Sau khi duyệt, bạn cần tự chuyển khoản NGOÀI hệ thống rồi quay lại đánh dấu &quot;Đã chuyển&quot;.
          </DialogDescription>
          {approveTarget && Number(approveTarget.teacher_available_balance) < 0 && (
            // Quyết định #8: số dư âm do hoàn tiền sau khi đã rút — admin phải thấy cảnh báo trước
            // khi duyệt chi thêm tiền cho giảng viên này.
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Số dư hiện tại của giảng viên này đang âm (
                {formatWithdrawalAmount(approveTarget.teacher_available_balance)}). Cân nhắc từ chối
                yêu cầu này.
              </span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveTarget(null)}>
              Huỷ
            </Button>
            <Button isLoading={approveMutation.isPending} onClick={confirmApprove}>
              Xác nhận duyệt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog từ chối — bắt buộc nhập lý do */}
      <Dialog open={!!rejectTarget} onOpenChange={(open) => !open && closeReject()}>
        <DialogContent>
          <DialogTitle>Từ chối yêu cầu rút tiền?</DialogTitle>
          <DialogDescription>
            Giảng viên <strong>{rejectTarget?.teacher_name || rejectTarget?.teacher_email}</strong>{" "}
            — số tiền <strong>{rejectTarget ? formatWithdrawalAmount(rejectTarget.amount) : ""}</strong>.
          </DialogDescription>
          <div className="mt-2">
            <Label htmlFor="reject-reason" className="mb-1 block text-sm font-medium leading-normal">
              Lý do từ chối <span className="text-red-600 dark:text-red-400">*</span>
            </Label>
            <Textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              maxLength={REASON_MAX_LEN}
              rows={3}
              placeholder="Ví dụ: Thông tin ngân hàng không khớp hồ sơ giảng viên"
            />
            <p className="mt-1 text-right text-xs text-muted-foreground">{rejectReason.length}/{REASON_MAX_LEN}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeReject}>
              Huỷ
            </Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              isLoading={rejectMutation.isPending}
              onClick={confirmReject}
            >
              Xác nhận từ chối
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog đánh dấu đã chuyển — bắt buộc nhập mã giao dịch ngân hàng */}
      <Dialog open={!!completeTarget} onOpenChange={(open) => !open && closeComplete()}>
        <DialogContent>
          <DialogTitle>Đánh dấu đã chuyển khoản?</DialogTitle>
          <DialogDescription>
            Chỉ xác nhận SAU KHI đã thực sự chuyển khoản{" "}
            <strong>{completeTarget ? formatWithdrawalAmount(completeTarget.amount) : ""}</strong> cho{" "}
            <strong>{completeTarget?.teacher_name || completeTarget?.teacher_email}</strong>.
          </DialogDescription>
          <div className="mt-2">
            <Label htmlFor="transaction-id" className="mb-1 block text-sm font-medium leading-normal">
              Mã giao dịch ngân hàng <span className="text-red-600 dark:text-red-400">*</span>
            </Label>
            <Input
              id="transaction-id"
              placeholder="VD: FT2609271234"
              value={transactionIdInput}
              onChange={(e) => setTransactionIdInput(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeComplete}>
              Huỷ
            </Button>
            <Button
              disabled={!transactionIdInput.trim() || completeMutation.isPending}
              isLoading={completeMutation.isPending}
              onClick={confirmComplete}
            >
              Xác nhận đã chuyển
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
