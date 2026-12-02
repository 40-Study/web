import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { coinService, type CoinPurchase } from "@/services/coin.service";
import { useAuthStore } from "@/stores/auth.store";
import { ApiError } from "@/lib/errors";
import { canUseCoinWallet } from "@/lib/routes";

export const coinKeys = {
  all: ["coins"] as const,
  wallet: () => [...coinKeys.all, "wallet"] as const,
  transactions: (params?: Record<string, unknown>) =>
    [...coinKeys.all, "transactions", params] as const,
  packages: () => [...coinKeys.all, "packages"] as const,
  purchases: () => [...coinKeys.all, "purchases"] as const,
};

export function useCoinWallet() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const activeRole = useAuthStore((s) => s.activeRole);
  return useQuery({
    queryKey: coinKeys.wallet(),
    queryFn: () => coinService.getWallet(),
    // Chỉ vai đang dùng được vào /coins mới có ví: header mount cho MỌI vai nên không chặn ở đây thì
    // phụ huynh/admin vẫn bắn request thừa dù số dư đã bị ẩn. Theo `activeRole` (không phải danh sách
    // roles) để người nhiều vai đổi sang phụ huynh là ngừng gọi ngay.
    enabled: isAuthenticated && canUseCoinWallet(activeRole),
  });
}

export function useCoinTransactions(
  params?: { type?: string; page?: number; limit?: number },
  enabled = true
) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: coinKeys.transactions(params),
    queryFn: () => coinService.getTransactions(params),
    enabled: isAuthenticated && enabled,
  });
}

export function useCoinPackages() {
  return useQuery({
    queryKey: coinKeys.packages(),
    queryFn: () => coinService.listPackages(),
  });
}

export function usePurchaseCoins() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ packageId, paymentMethod }: { packageId: string; paymentMethod: string }) =>
      coinService.createPurchase(packageId, paymentMethod),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: coinKeys.purchases(), refetchType: "none" });
      toast.success("Đã mở đơn nạp xu");
    },
    onError: () => toast.error("Không thể mua xu"),
  });
}

export function useVerifyPurchase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (purchaseId: string) => coinService.verifyPurchase(purchaseId),
    onSuccess: (data) => {
      // status="PENDING" KHÔNG phải lỗi — backend chưa thấy giao dịch ngân hàng
      // khớp mã, client cần poll lại (xem usePurchaseVerificationPolling).
      if (data.status === "COMPLETED") {
        qc.invalidateQueries({ queryKey: coinKeys.all });
        toast.success("Xu đã được cộng vào ví");
      }
    },
    onError: (error) => {
      const message =
        error instanceof ApiError && error.message ? error.message : "Không thể xác thực đơn mua";
      toast.error(message);
    },
  });
}

// Dự phòng cho socket payment_status (xem PAYMENT_STATUS_POLL_INTERVAL_MS ở use-orders).
export const VERIFY_POLL_INTERVAL_MS = 12_000;
const VERIFY_POLL_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Poll POST /coins/purchases/:id/verify mỗi VERIFY_POLL_INTERVAL_MS cho tới khi COMPLETED, lỗi
 * thật (vd "payment amount mismatch"), hoặc hết ~10 phút. status="PENDING"
 * không phải lỗi — tiếp tục poll, không hiển thị toast lỗi.
 */
export function usePurchaseVerificationPolling(purchaseId: string, enabled: boolean) {
  const qc = useQueryClient();
  // Mốc bắt đầu poll — ổn định trong suốt vòng đời hook (không đổi mỗi lần
  // refetch), dùng để tính hết hạn ~10 phút thay vì so sánh nhầm với thời
  // điểm fetch gần nhất (luôn ~0ms sau mỗi lần poll thành công).
  const startedAtRef = useRef<number | null>(null);
  if (enabled && startedAtRef.current === null) {
    startedAtRef.current = Date.now();
  }
  if (!enabled) {
    startedAtRef.current = null;
  }

  const query = useQuery({
    queryKey: [...coinKeys.all, "verify-poll", purchaseId],
    queryFn: async (): Promise<CoinPurchase> => {
      const result = await coinService.verifyPurchase(purchaseId);
      return result;
    },
    enabled: enabled && !!purchaseId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "COMPLETED" || status === "FAILED" || status === "REFUNDED") return false;
      // M-02: lỗi thật (vd "payment amount mismatch") khiến data luôn undefined
      // — trước đây interval không dừng, poll vô ích suốt 10 phút và dialog
      // không bao giờ hiện lỗi cho user.
      if (query.state.status === "error") return false;
      const startedAt = startedAtRef.current ?? Date.now();
      if (Date.now() - startedAt > VERIFY_POLL_TIMEOUT_MS) return false;
      return VERIFY_POLL_INTERVAL_MS;
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const credited = useRef("");
  useEffect(() => {
    if (query.data?.status !== "COMPLETED" || credited.current === purchaseId) return;
    credited.current = purchaseId;
    void qc.invalidateQueries({ queryKey: coinKeys.wallet() });
    void qc.invalidateQueries({ queryKey: [...coinKeys.all, "transactions"] });
    void qc.invalidateQueries({ queryKey: coinKeys.purchases() });
  }, [query.data?.status, purchaseId, qc]);
  return query;
}

export function useSendCoinGift() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      receiverId,
      amount,
      message,
    }: {
      receiverId: string;
      amount: number;
      message?: string;
    }) => coinService.sendGift(receiverId, amount, message),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: coinKeys.wallet() });
      qc.invalidateQueries({ queryKey: coinKeys.transactions() });
      toast.success("Tặng xu thành công");
    },
    onError: () => toast.error("Không thể tặng xu"),
  });
}

export function useCoinPurchases(page = 1, enabled = true) {
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: [...coinKeys.purchases(), page],
    queryFn: () => coinService.listPurchases({ page, limit: 10 }),
    enabled: authenticated && enabled,
    refetchOnWindowFocus: false,
  });
}
