/**
 * React Query cho học phí phụ huynh (services/parent-tuition.service.ts). Poll trạng thái thanh toán dùng lại nhịp và
 * cửa sổ đối chiếu của luồng học viên (`nextPaymentPollDelay`), cộng thêm điểm dừng theo `payment_state` của phụ huynh.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BANK_UNAVAILABLE_NOTICE, keepCompletedPaymentStatus, nextPaymentPollDelay } from "@/hooks/queries/use-orders";
import {
  parentTuitionErrorMessage,
  parentTuitionService,
  type ChildOrdersParams,
  type CreateChildOrderBody,
  type ParentPaymentStatus,
} from "@/services/parent-tuition.service";
import { ApiError } from "@/lib/errors";

export const parentTuitionKeys = {
  all: ["parent-tuition"] as const,
  orders: (childId: string) => [...parentTuitionKeys.all, "orders", childId] as const,
  ordersList: (childId: string, params: ChildOrdersParams) => [...parentTuitionKeys.orders(childId), "list", params] as const,
  order: (childId: string, orderId: string) => [...parentTuitionKeys.orders(childId), "detail", orderId] as const,
  paymentStatus: (childId: string, orderId: string) =>
    [...parentTuitionKeys.orders(childId), "payment-status", orderId] as const,
};

/** 403 (không liên kết / tắt quyền) và 404 là kết quả cuối, thử lại vô ích; lỗi khác thử lại như mặc định. */
function retryUnlessDenied(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && (error.status === 403 || error.status === 404 || error.status === 400)) return false;
  return failureCount < 3;
}

export function useChildOrders(childId: string, params: ChildOrdersParams) {
  return useQuery({
    queryKey: parentTuitionKeys.ordersList(childId, params),
    queryFn: () => parentTuitionService.listChildOrders(childId, params),
    enabled: !!childId,
    placeholderData: keepPreviousData,
    retry: retryUnlessDenied,
  });
}

export function useChildOrder(childId: string, orderId: string) {
  return useQuery({
    queryKey: parentTuitionKeys.order(childId, orderId),
    queryFn: () => parentTuitionService.getChildOrder(childId, orderId),
    enabled: !!childId && !!orderId,
    retry: retryUnlessDenied,
  });
}

/**
 * Nhịp poll kế tiếp hoặc `false` để dừng. Dừng ngay khi `payment_state` là kết quả cuối (`success` / `failed`), kể cả khi
 * `status` thô chưa nằm trong tập kết thúc của luồng học viên; còn lại theo `nextPaymentPollDelay` (dừng sau hạn mã +
 * cửa sổ đối chiếu). `unknown` (đang đối soát) vẫn poll tiếp trong cửa sổ đó.
 */
export function nextParentPaymentPollDelay(
  data: Pick<ParentPaymentStatus, "status" | "payment_state"> | undefined,
  expiresAt?: string | null,
  now = Date.now()
): number | false {
  if (data?.payment_state === "success" || data?.payment_state === "failed") return false;
  return nextPaymentPollDelay(data?.status, expiresAt, now);
}

export function useParentPaymentStatus(childId: string, orderId: string, enabled: boolean, expiresAt?: string | null) {
  const qc = useQueryClient();
  const key = parentTuitionKeys.paymentStatus(childId, orderId);
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const fetched = await parentTuitionService.getPaymentStatus(childId, orderId);
      return keepCompletedPaymentStatus(qc.getQueryData<ParentPaymentStatus>(key), fetched);
    },
    enabled: !!childId && !!orderId && enabled,
    staleTime: 4000,
    refetchInterval: (query) => nextParentPaymentPollDelay(query.state.data, expiresAt),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

export function useParentCreatePaymentIntent(childId: string) {
  return useMutation({
    mutationFn: ({ orderId, idempotencyKey }: { orderId: string; idempotencyKey: string }) =>
      parentTuitionService.createPaymentIntent(childId, orderId, idempotencyKey),
  });
}

/** Mua ngay cho con. Thành công: làm mới danh sách đơn của con (tab Học phí). */
export function useParentCreateChildOrder(childId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: CreateChildOrderBody; idempotencyKey: string }) =>
      parentTuitionService.createChildOrder(childId, body, idempotencyKey),
    onSuccess: () => invalidateOrder(qc, childId),
  });
}

/** Phụ huynh huỷ đơn mình đã mua cho con. Thành công hay lỗi trạng thái: làm mới đơn. */
export function useParentCancelChildOrder(childId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => parentTuitionService.cancelChildOrder(childId, orderId),
    onSuccess: () => {
      invalidateOrder(qc, childId);
      toast.success("Đã huỷ đơn.");
    },
    onError: (error) => {
      invalidateOrder(qc, childId);
      toast.error(parentTuitionErrorMessage(error, "Chưa huỷ được đơn, vui lòng thử lại."));
    },
  });
}

function invalidateOrder(qc: ReturnType<typeof useQueryClient>, childId: string) {
  // Danh sách + chi tiết cùng tiền tố `orders(childId)`: payment_state của thẻ đơn đổi theo.
  void qc.invalidateQueries({ queryKey: parentTuitionKeys.orders(childId) });
}

/** Nút "Tôi đã chuyển khoản". Kết quả ghi thẳng vào cache poll để hộp chuyển màn ngay. */
export function useParentCheckPayment(childId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => parentTuitionService.checkPayment(childId, orderId),
    onSuccess: (data, orderId) => {
      qc.setQueryData(parentTuitionKeys.paymentStatus(childId, orderId), data);
      if (data.bank_unavailable) toast.warning(BANK_UNAVAILABLE_NOTICE);
      if (data.payment_state === "success" || data.payment_state === "failed") invalidateOrder(qc, childId);
    },
    onError: (error) => {
      toast.error(parentTuitionErrorMessage(error, "Chưa kiểm tra được giao dịch, vui lòng thử lại sau."));
    },
  });
}

/** Làm mới đơn của con sau khi thanh toán xong / đổi trạng thái. */
export function useInvalidateChildOrders(childId: string) {
  const qc = useQueryClient();
  return () => invalidateOrder(qc, childId);
}
