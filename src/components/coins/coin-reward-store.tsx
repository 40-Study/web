"use client";

import { useState } from "react";
import { Gift, Loader2, Copy, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QueryState } from "@/components/common/query-state";
import { useCoinRewards, useRedeemCoinReward } from "@/hooks/queries/use-coin-rewards";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import type { CoinReward, CoinRewardRedeemResult } from "@/services/coin-reward.service";

const formatNumber = (n: number) => new Intl.NumberFormat("vi-VN").format(n);

function stockLabel(stock: number | null): string {
  if (stock === null) return "Không giới hạn";
  if (stock <= 0) return "Hết hàng";
  return `Còn ${formatNumber(stock)}`;
}

/** Hộp thoại đổi một phần quà: xác nhận -> gọi redeem -> hiện mã voucher, hoặc lỗi 409 kèm nút thử lại (cùng key). */
function RedeemDialog({
  reward,
  balance,
  redeem,
  onClose,
}: {
  reward: CoinReward;
  balance?: number;
  redeem: ReturnType<typeof useRedeemCoinReward>;
  onClose: () => void;
}) {
  const [result, setResult] = useState<CoinRewardRedeemResult | null>(null);
  const short = balance !== undefined && balance < reward.coin_cost;

  async function confirm() {
    try {
      setResult(await redeem.mutateAsync(reward.id));
    } catch {
      /* Lỗi hiện trong hộp thoại (redeem.error). */
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Đã sao chép mã voucher");
    } catch {
      toast.error("Không sao chép được, hãy chép tay mã voucher.");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !redeem.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{result ? "Đổi quà thành công" : `Đổi "${reward.title}"`}</DialogTitle>
        </DialogHeader>
        {result ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Voucher đã được thêm vào ví của bạn.
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-gray-300 p-3 dark:border-gray-600">
              <code className="font-mono text-lg font-semibold text-gray-900 dark:text-gray-100" data-testid="voucher-code">
                {result.voucher_code}
              </code>
              <Button size="sm" variant="outline" onClick={() => void copyCode(result.voucher_code)}>
                <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Sao chép
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">Số dư còn lại: {formatNumber(result.coin_balance)} xu</p>
            <Button className="w-full" onClick={onClose}>
              Xong
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {reward.description && <p className="text-sm text-muted-foreground">{reward.description}</p>}
            <p className="text-sm">
              Giá: <strong>{formatNumber(reward.coin_cost)} xu</strong>
              {balance !== undefined && <span className="text-muted-foreground"> · Bạn có {formatNumber(balance)} xu</span>}
            </p>
            {short && !redeem.isError && (
              <p className="text-xs text-amber-700 dark:text-amber-300">Số dư hiện tại có thể không đủ để đổi phần quà này.</p>
            )}
            {redeem.isError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {liveGameErrorMessage(redeem.error, "Không đổi được quà, vui lòng thử lại.", "Phần quà này không còn được đổi.")}
              </p>
            )}
            <Button className="w-full" onClick={() => void confirm()} disabled={redeem.isPending}>
              {redeem.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Gift className="mr-2 h-4 w-4" />}
              {redeem.isError ? "Thử lại" : "Xác nhận đổi"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** G21: cửa hàng đổi xu lấy voucher (GET /coins/rewards). */
export function CoinRewardStore({ balance, enabled = true }: { balance?: number; enabled?: boolean }) {
  const rewards = useCoinRewards(enabled);
  // Mutation (và Idempotency-Key theo từng món) sống ở cấp cửa hàng: đóng hộp thoại sau lỗi mạng rồi mở lại CÙNG món
  // vẫn gửi lại đúng key, backend không trừ xu hai lần nếu lần trước thực ra đã thành công.
  const redeem = useRedeemCoinReward();
  const [selected, setSelected] = useState<CoinReward | null>(null);
  const open = (reward: CoinReward) => {
    redeem.reset();
    setSelected(reward);
  };

  return (
    <QueryState
      showStaleNotice={false}
      hasData={rewards.data !== undefined}
      isLoading={rewards.isLoading}
      isError={rewards.isError}
      error={rewards.error}
      onRetry={() => rewards.refetch()}
    >
      {rewards.data?.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Phần quà đổi bằng xu">
          {rewards.data.map((reward) => {
            const soldOut = reward.stock !== null && reward.stock <= 0;
            return (
              <li
                key={reward.id}
                className="flex flex-col rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
              >
                <div className="mb-2 inline-grid h-9 w-9 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <Gift className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-semibold text-gray-900 dark:text-gray-100">{reward.title}</h3>
                {reward.description && (
                  <p className="mt-1 line-clamp-3 text-sm text-gray-600 dark:text-gray-400">{reward.description}</p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <div>
                    <p className="font-semibold text-amber-600 dark:text-amber-400">{formatNumber(reward.coin_cost)} xu</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{stockLabel(reward.stock)}</p>
                  </div>
                  <Button size="sm" disabled={soldOut} onClick={() => open(reward)} aria-label={`Đổi ${reward.title}`}>
                    {soldOut ? "Hết hàng" : "Đổi"}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-600 dark:border-gray-700 dark:text-gray-400">
          Hiện chưa có phần quà nào để đổi. Vui lòng quay lại sau.
        </p>
      )}
      {selected && <RedeemDialog key={selected.id} reward={selected} balance={balance} redeem={redeem} onClose={() => setSelected(null)} />}
    </QueryState>
  );
}
