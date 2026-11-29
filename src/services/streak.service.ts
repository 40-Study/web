/**
 * Chuỗi ngày học + thẻ đóng băng chuỗi (contract C3, backend PR #165).
 * Shape lấy từ backend `internal/dto/live_game_dto.go` (StreakMeResponse, StreakFreezePurchaseResponse).
 */

import { api } from "@/lib/api-client";

type Envelope<T> = { message: string; data: T };

export interface StreakMe {
  /** Chuỗi còn hiệu lực hôm nay (đã đứt thì 0). */
  current_streak: number;
  longest_streak: number;
  freeze_count: number;
  freeze_price_coins: number;
}

export interface StreakFreezePurchaseResult {
  freeze_count: number;
  coin_balance: number;
}

export const streakService = {
  /** GET /gamification/streak/me */
  getMine: () => api.get<Envelope<StreakMe>>("/gamification/streak/me").then((r) => r.data.data),

  /** POST /gamification/streak/freeze/purchase — 409 INSUFFICIENT_COINS. */
  purchaseFreeze: (idempotencyKey: string) =>
    api
      .post<Envelope<StreakFreezePurchaseResult>>("/gamification/streak/freeze/purchase", undefined, {
        headers: { "Idempotency-Key": idempotencyKey },
      })
      .then((r) => r.data.data),
};
