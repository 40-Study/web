import { useQuery } from "@tanstack/react-query";
import { streakService } from "@/services/streak.service";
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
