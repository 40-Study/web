/**
 * Chuỗi ngày học (contract C3). Thẻ đóng băng đã ngừng bán nên không còn gọi API mua.
 * Shape lấy từ backend `internal/dto/live_game_dto.go` (StreakMeResponse).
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

export const streakService = {
  /** GET /gamification/streak/me */
  getMine: () => api.get<Envelope<StreakMe>>("/gamification/streak/me").then((r) => r.data.data),
};
