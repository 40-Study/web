import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { streakService, type StreakMe } from "@/services/streak.service";
import { coinKeys } from "@/hooks/queries/use-coins";
import { useIdempotencyKey } from "@/hooks/use-idempotency-key";
import { liveGameErrorMessage } from "@/lib/live-game-errors";
import { canUseCoinWallet } from "@/lib/routes";
import { useAuthStore } from "@/stores/auth.store";

export const streakKeys = {
  all: ["streak"] as const,
  me: () => [...streakKeys.all, "me"] as const,
};

/** GET /gamification/streak/me — cùng điều kiện với ví xu (phụ huynh không có chuỗi/ví). */
export function useMyStreak() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const activeRole = useAuthStore((s) => s.activeRole);
  return useQuery({
    queryKey: streakKeys.me(),
    queryFn: () => streakService.getMine(),
    enabled: isAuthenticated && canUseCoinWallet(activeRole),
  });
}

/**
 * POST /gamification/streak/freeze/purchase. Key giữ nguyên qua các lần thử lại của CÙNG một lần mua (xem
 * useIdempotencyKey); thành công mới bỏ key để lần mua sau là giao dịch mới.
 */
export function usePurchaseStreakFreeze() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: () => streakService.purchaseFreeze(idem.keyFor("streak-freeze")),
    onSuccess: (result) => {
      idem.reset();
      qc.setQueryData<StreakMe>(streakKeys.me(), (old) => (old ? { ...old, freeze_count: result.freeze_count } : old));
      void qc.invalidateQueries({ queryKey: streakKeys.me() });
      void qc.invalidateQueries({ queryKey: coinKeys.wallet() });
      void qc.invalidateQueries({ queryKey: [...coinKeys.all, "transactions"] });
      toast.success("Đã mua thẻ đóng băng chuỗi");
    },
    onError: (error) =>
      toast.error("Không mua được thẻ đóng băng", {
        description: liveGameErrorMessage(error, "Có lỗi xảy ra, vui lòng thử lại."),
      }),
  });
}
