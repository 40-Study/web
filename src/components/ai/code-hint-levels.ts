import type { CodeErrorCategory, HintLevel } from "@/services/ai.service";

/** Ý nghĩa 3 mức gợi ý (backend PR #166: 1 = hướng tư duy, 2 = chỉ chỗ sai, 3 = giả mã từng bước). */
export const HINT_LEVEL_LABELS: Record<HintLevel, string> = {
  1: "Gợi ý hướng suy nghĩ",
  2: "Chỉ ra chỗ có thể sai",
  3: "Các bước giải (giả mã)",
};

export const ERROR_CATEGORY_LABELS: Record<CodeErrorCategory, string> = {
  syntax: "Lỗi cú pháp / biên dịch",
  runtime: "Lỗi khi chạy chương trình",
  mle: "Vượt giới hạn bộ nhớ",
  tle: "Vượt giới hạn thời gian",
  wrong_answer: "Sai kết quả",
};

export const MAX_HINT_LEVEL: HintLevel = 3;

/**
 * Mức gợi ý kế tiếp: tăng dần, mỗi lần mở thêm một mức, tối đa 3. `received` là các mức đã nhận được gợi ý (AI trả
 * lời thành công); lần gọi lỗi/AI tắt không tính, nên bấm lại vẫn xin đúng mức đó.
 */
export function nextHintLevel(received: readonly HintLevel[]): HintLevel | null {
  const highest = received.reduce<number>((max, level) => Math.max(max, level), 0);
  return highest >= MAX_HINT_LEVEL ? null : ((highest + 1) as HintLevel);
}
