/**
 * Quản trị phần thưởng đổi xu (contract C3, backend PR #165, quyền SYSTEM_SETTINGS_MANAGE).
 * Shape: `dto.CreateCoinRewardRequest`, `dto.UpdateCoinRewardRequest`, `dto.CoinRewardResponse` (live_game_dto.go).
 */

import { api } from "@/lib/api-client";
import type { CoinReward } from "@/services/coin-reward.service";

type Envelope<T> = { message: string; data: T };

/**
 * Món trong danh sách admin. Backend hiện KHÔNG trả `is_active` (toCoinRewardResponse) dù PATCH nhận field này; khi
 * backend bổ sung thì web đọc thẳng, còn chưa có thì trang suy từ GET /coins/rewards (chỉ trả món đang bật).
 */
export interface AdminCoinReward extends CoinReward {
  is_active?: boolean;
}

export interface CreateCoinRewardInput {
  voucher_id: string;
  title: string;
  description?: string;
  coin_cost: number;
  /** Bỏ trống/null = không giới hạn kho. */
  stock?: number | null;
}

/** Trường vắng = giữ nguyên. Gỡ giới hạn kho bằng `clear_stock: true` (stock null không phân biệt được với "không gửi"). */
export interface UpdateCoinRewardInput {
  title?: string;
  description?: string;
  coin_cost?: number;
  stock?: number;
  clear_stock?: boolean;
  is_active?: boolean;
}

export const adminCoinRewardService = {
  /** GET /admin/coin-rewards — cả món đang tắt. */
  list: () =>
    api.get<Envelope<AdminCoinReward[] | null>>("/admin/coin-rewards").then((r) => r.data.data ?? []),

  /** POST /admin/coin-rewards -> 201. Voucher không tồn tại: 400 ERR_VALIDATION. */
  create: (input: CreateCoinRewardInput) =>
    api.post<Envelope<AdminCoinReward>>("/admin/coin-rewards", input).then((r) => r.data.data),

  /** PATCH /admin/coin-rewards/:id */
  update: (id: string, input: UpdateCoinRewardInput) =>
    api.patch<Envelope<AdminCoinReward>>(`/admin/coin-rewards/${id}`, input).then((r) => r.data.data),

  /** DELETE /admin/coin-rewards/:id — xoá mềm. */
  remove: (id: string) => api.delete<{ message: string }>(`/admin/coin-rewards/${id}`).then((r) => r.data),
};
