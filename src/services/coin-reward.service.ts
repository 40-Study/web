/**
 * Đổi xu lấy voucher (contract C3, backend PR #165).
 * Shape lấy từ backend `internal/dto/live_game_dto.go` (CoinRewardResponse, CoinRewardRedeemResponse).
 */

import { api } from "@/lib/api-client";

type Envelope<T> = { message: string; data: T };

export interface CoinReward {
  id: string;
  voucher_id: string;
  title: string;
  description: string;
  coin_cost: number;
  /** null = không giới hạn, 0 = hết hàng. */
  stock: number | null;
}

export interface CoinRewardRedeemResult {
  user_voucher_id: string;
  voucher_code: string;
  coin_balance: number;
}

export const coinRewardService = {
  /** GET /coins/rewards — đang bật, rẻ trước. */
  list: () =>
    api.get<Envelope<CoinReward[] | null>>("/coins/rewards").then((r) => r.data.data ?? []),

  /**
   * POST /coins/rewards/:id/redeem — 409 OUT_OF_STOCK / INSUFFICIENT_COINS / VOUCHER_ALREADY_OWNED /
   * REWARD_UNAVAILABLE, 404 khi món đã tắt. Lỗi nào cũng không trừ xu.
   */
  redeem: (rewardId: string, idempotencyKey: string) =>
    api
      .post<Envelope<CoinRewardRedeemResult>>(`/coins/rewards/${rewardId}/redeem`, undefined, {
        headers: { "Idempotency-Key": idempotencyKey },
      })
      .then((r) => r.data.data),
};
