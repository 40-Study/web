import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coinRewardService } from "@/services/coin-reward.service";
import { coinKeys } from "@/hooks/queries/use-coins";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { liveGameErrorCode } from "@/lib/live-game-errors";
import { canUseCoinWallet } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";

export const coinRewardKeys = {
  all: ["coin-rewards"] as const,
  list: () => [...coinRewardKeys.all, "list"] as const,
};

/** Mã 409 làm danh sách quà đổi (hết hàng / voucher gốc tắt): tải lại để thẻ quà hiện đúng trạng thái. */
const STALE_REWARD_CODES = new Set(["OUT_OF_STOCK", "REWARD_UNAVAILABLE"]);

export function useCoinRewards(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const activeRole = useAuthStore((s) => s.activeRole);
  return useQuery({
    queryKey: coinRewardKeys.list(),
    queryFn: () => coinRewardService.list(),
    enabled: enabled && isAuthenticated && canUseCoinWallet(activeRole),
  });
}

/**
 * POST /coins/rewards/:id/redeem. Key theo từng phần quà: bấm lại cùng món (sau lỗi mạng/5xx/409) dùng lại key,
 * đổi sang món khác hoặc đổi xong thì ra key mới. Lỗi hiển thị ở hộp thoại (nơi gọi), không toast ở đây.
 */
export function useRedeemCoinReward() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (rewardId: string) => coinRewardService.redeem(rewardId, idem.keyFor(rewardId)),
    onSuccess: () => {
      idem.reset();
      void qc.invalidateQueries({ queryKey: coinRewardKeys.all });
      void qc.invalidateQueries({ queryKey: coinKeys.wallet() });
      void qc.invalidateQueries({ queryKey: [...coinKeys.all, "transactions"] });
    },
    onError: (error) => {
      const code = liveGameErrorCode(error);
      if ((code && STALE_REWARD_CODES.has(code)) || (error as { status?: number })?.status === 404) {
        void qc.invalidateQueries({ queryKey: coinRewardKeys.all });
      }
    },
  });
}
