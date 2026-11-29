import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  adminCoinRewardService,
  type AdminCoinReward,
  type CreateCoinRewardInput,
  type UpdateCoinRewardInput,
} from "@/services/admin-coin-reward.service";
import { coinRewardService } from "@/services/coin-reward.service";
import { coinRewardKeys } from "@/hooks/queries/use-coin-rewards";
import { ApiError } from "@/lib/errors";

export const adminCoinRewardKeys = {
  all: ["admin-coin-rewards"] as const,
  list: () => [...adminCoinRewardKeys.all, "list"] as const,
};

/** Món admin kèm trạng thái bật/tắt: `is_active` của backend, null = không xác định được (chỉ ở nhánh fallback). */
export type AdminCoinRewardRow = Omit<AdminCoinReward, "is_active"> & { is_active: boolean | null };

/**
 * GET /admin/coin-rewards kèm trạng thái bật/tắt. Backend PR #170 trả `is_active` trên mọi món nên đọc thẳng.
 * Chỉ khi có món thiếu field (backend cũ) mới gọi thêm GET /coins/rewards để suy: món có trong danh sách công khai
 * (chỉ món đang bật) là đang bật.
 */
export function useAdminCoinRewards() {
  return useQuery({
    queryKey: adminCoinRewardKeys.list(),
    queryFn: async (): Promise<AdminCoinRewardRow[]> => {
      const all = await adminCoinRewardService.list();
      const needsFallback = all.some((r) => typeof r.is_active !== "boolean");
      // Danh sách công khai chỉ để suy trạng thái: nó lỗi thì trạng thái là "không rõ" (null), không làm hỏng cả trang.
      const active = needsFallback ? await coinRewardService.list().catch(() => null) : null;
      const activeIds = active ? new Set(active.map((r) => r.id)) : null;
      return all.map((r) => ({
        ...r,
        is_active: typeof r.is_active === "boolean" ? r.is_active : activeIds ? activeIds.has(r.id) : null,
      }));
    },
  });
}

/** Câu lỗi tiếng Việt cho thao tác quản trị (backend trả mã ở `error`, message là mã chứ không phải câu). */
export function adminCoinRewardErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === 400) return "Dữ liệu không hợp lệ hoặc voucher không tồn tại.";
  if (error.status === 403) return "Bạn cần quyền quản trị cấu hình hệ thống để quản lý phần thưởng.";
  if (error.status === 404) return "Phần thưởng không còn tồn tại. Danh sách đã được tải lại.";
  return fallback;
}

function useInvalidateRewards() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: adminCoinRewardKeys.all });
    void qc.invalidateQueries({ queryKey: coinRewardKeys.all });
  };
}

export function useCreateCoinReward() {
  const invalidate = useInvalidateRewards();
  return useMutation({
    mutationFn: (input: CreateCoinRewardInput) => adminCoinRewardService.create(input),
    onSuccess: () => {
      invalidate();
      toast.success("Đã tạo phần thưởng");
    },
    onError: (error) => toast.error(adminCoinRewardErrorMessage(error, "Không tạo được phần thưởng.")),
  });
}

export function useUpdateCoinReward() {
  const invalidate = useInvalidateRewards();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCoinRewardInput }) => adminCoinRewardService.update(id, input),
    onSuccess: () => {
      invalidate();
      toast.success("Đã lưu phần thưởng");
    },
    onError: (error) => {
      invalidate();
      toast.error(adminCoinRewardErrorMessage(error, "Không lưu được phần thưởng."));
    },
  });
}

export function useDeleteCoinReward() {
  const invalidate = useInvalidateRewards();
  return useMutation({
    mutationFn: (id: string) => adminCoinRewardService.remove(id),
    onSuccess: () => {
      invalidate();
      toast.success("Đã xoá phần thưởng");
    },
    onError: (error) => {
      invalidate();
      toast.error(adminCoinRewardErrorMessage(error, "Không xoá được phần thưởng."));
    },
  });
}
