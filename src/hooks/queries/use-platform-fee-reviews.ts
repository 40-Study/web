import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import {
  platformFeeService,
  type PaymentReviewAction,
  type PaymentReviewStatus,
} from "@/services/platform-fee.service";
import { platformFeeKeys } from "./use-platform-fee";

/** Hàng đối soát phí sàn (admin): khoản chuyển không được tự ghi nhận (hoá đơn đã huỷ, sai số tiền...). */
export function useAdminPlatformFeeReviews(params: { status: PaymentReviewStatus | ""; page: number }) {
  return useQuery({
    queryKey: platformFeeKeys.adminReviews(params),
    queryFn: () => platformFeeService.adminListPaymentReviews({ ...params, page_size: 20 }),
    // Giữ trang/bộ lọc cũ trên màn hình trong lúc tải trang mới để danh sách không nhấp nháy về khung chờ.
    placeholderData: keepPreviousData,
  });
}

export function useAdminResolvePlatformFeeReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: PaymentReviewAction; note?: string }) =>
      platformFeeService.adminResolvePaymentReview(id, action, note),
    onSuccess: (_rv, vars) => {
      void qc.invalidateQueries({ queryKey: [...platformFeeKeys.all, "admin"] });
      toast.success(vars.action === "EXTEND" ? "Đã ghi nhận và gia hạn cho đối tác" : "Đã đánh dấu hoàn tiền");
    },
    onError: (error) => toast.error(getErrorMessage(error, "Không xử lý được khoản đối soát")),
  });
}
