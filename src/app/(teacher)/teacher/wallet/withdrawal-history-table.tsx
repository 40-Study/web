"use client";

/**
 * Bảng lịch sử yêu cầu rút tiền của giảng viên + nút "Huỷ yêu cầu" (QA vòng 2, Q2).
 *
 * Chỉ yêu cầu còn `pending` mới có nút huỷ: đã duyệt nghĩa là admin đang chuyển khoản, backend
 * trả 409 nếu cố huỷ. Huỷ có hộp xác nhận vì không hoàn tác được (muốn rút lại thì gửi yêu cầu mới).
 */

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCancelWithdrawal } from "@/hooks/queries/use-wallet";
import { formatVnDateThenTime } from "@/lib/vn-datetime";
import {
  formatWithdrawalAmount,
  getWithdrawalStatusLabel,
  getWithdrawalStatusVariant,
} from "@/lib/withdrawal-format";
import type { WithdrawalItem } from "@/services/wallet.service";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Bỏ giây (Q3-22): "28/09/2026 08:00", cùng múi giờ VN với các trang khác. */
const formatDate = formatVnDateThenTime;

/** Mã rút gọn — 8 ký tự đầu của uuid, đủ để phân biệt trong 1 trang lịch sử. */
function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function noteFor(w: WithdrawalItem): string {
  if (w.status === "rejected" && w.rejection_reason) return `Lý do từ chối: ${w.rejection_reason}`;
  if (w.status === "completed" && w.transaction_id) return `Mã GD: ${w.transaction_id}`;
  if (w.status === "cancelled") return "Bạn đã huỷ yêu cầu này";
  return "—";
}

export function WithdrawalHistoryTable({ items }: { items: WithdrawalItem[] }) {
  const cancelWithdrawal = useCancelWithdrawal();
  const [confirming, setConfirming] = useState<WithdrawalItem | null>(null);

  function confirmCancel() {
    if (!confirming) return;
    // Đóng hộp thoại cả khi lỗi: hook đã báo lỗi + làm mới danh sách để hiện trạng thái thật.
    cancelWithdrawal.mutate(confirming.id, { onSettled: () => setConfirming(null) });
  }

  return (
    <>
      {/* Q3-21: dưới md bảng 7 cột bị cắt cột trạng thái/thao tác -> hiện dạng thẻ; từ md trở lên giữ bảng. */}
      <ul className="space-y-3 md:hidden" data-testid="withdrawal-cards">
        {items.map((w) => (
          <li key={w.id} className="rounded-lg border p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium">{shortId(w.id)}</p>
                <p className="text-base font-semibold">{formatWithdrawalAmount(w.amount)}</p>
              </div>
              <Badge variant={getWithdrawalStatusVariant(w.status)} className="whitespace-nowrap">
                {getWithdrawalStatusLabel(w.status)}
              </Badge>
            </div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <dt>Ngày tạo</dt>
              <dd>{formatDate(w.created_at)}</dd>
              <dt>Ngày xử lý</dt>
              <dd>{formatDate(w.processed_at)}</dd>
              <dt>Ghi chú</dt>
              <dd>{noteFor(w)}</dd>
            </dl>
            {w.status === "pending" && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setConfirming(w)}
                data-testid={`cancel-withdrawal-card-${w.id}`}
              >
                Huỷ yêu cầu
              </Button>
            )}
          </li>
        ))}
      </ul>

      {/* relative: nhãn sr-only (position:absolute) ở cột thao tác phải bị khung cuộn chứa, nếu không nó kéo giãn cả trang ở 390px. */}
      <div className="relative hidden overflow-x-auto md:block" data-testid="withdrawal-table">
        <Table className="w-full min-w-[720px]">
          <TableHeader>
            <TableRow className="border-b text-left">
              <TableHead className="p-3 text-xs font-medium text-muted-foreground">MÃ RÚT</TableHead>
              <TableHead className="p-3 text-xs font-medium text-muted-foreground text-right">SỐ TIỀN</TableHead>
              <TableHead className="p-3 text-xs font-medium text-muted-foreground">TRẠNG THÁI</TableHead>
              <TableHead className="p-3 text-xs font-medium text-muted-foreground">NGÀY TẠO</TableHead>
              <TableHead className="p-3 text-xs font-medium text-muted-foreground">NGÀY XỬ LÝ</TableHead>
              <TableHead className="p-3 text-xs font-medium text-muted-foreground">GHI CHÚ</TableHead>
              <TableHead className="p-3 text-xs font-medium text-muted-foreground">
                <span className="sr-only">Thao tác</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((w) => (
              <TableRow key={w.id} className="border-b last:border-0 hover:bg-muted/50">
                <TableCell className="p-3 text-sm font-medium">{shortId(w.id)}</TableCell>
                <TableCell className="p-3 text-sm text-right font-medium">{formatWithdrawalAmount(w.amount)}</TableCell>
                <TableCell className="p-3">
                  <Badge variant={getWithdrawalStatusVariant(w.status)} className="whitespace-nowrap">
                    {getWithdrawalStatusLabel(w.status)}
                  </Badge>
                </TableCell>
                <TableCell className="p-3 text-sm text-muted-foreground">{formatDate(w.created_at)}</TableCell>
                <TableCell className="p-3 text-sm text-muted-foreground">{formatDate(w.processed_at)}</TableCell>
                <TableCell className="p-3 text-sm text-muted-foreground">{noteFor(w)}</TableCell>
                <TableCell className="p-3 text-right">
                  {w.status === "pending" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirming(w)}
                      data-testid={`cancel-withdrawal-${w.id}`}
                    >
                      Huỷ yêu cầu
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!confirming} onOpenChange={(open) => !open && !cancelWithdrawal.isPending && setConfirming(null)}>
        <DialogContent>
          <DialogTitle>Huỷ yêu cầu rút tiền?</DialogTitle>
          <DialogDescription>
            Yêu cầu <strong>{confirming ? shortId(confirming.id) : ""}</strong> —{" "}
            <strong>{confirming ? formatWithdrawalAmount(confirming.amount) : ""}</strong> sẽ bị huỷ và số
            tiền được trả lại vào số dư khả dụng. Bạn có thể gửi yêu cầu mới sau đó.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)} disabled={cancelWithdrawal.isPending}>
              Giữ yêu cầu
            </Button>
            <Button
              variant="destructive"
              onClick={confirmCancel}
              isLoading={cancelWithdrawal.isPending}
              disabled={cancelWithdrawal.isPending}
            >
              Xác nhận huỷ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
