/**
 * Câu lỗi khi chạy thử / nộp bài code trong màn làm bài tập lớp (AssignmentWorkOverlay).
 *
 * MeetApiError đặt `message` = `body.error ?? "HTTP <status>"`, `code` = `body.message`, `bodyCode` = `body.code`.
 * Backend trả lỗi nghiệp vụ của chấm bài theo dạng `{message, code}` (câu tiếng Việt nằm ở `message`), nên
 * chỉ đọc `err.message` như meetErrorMessage sẽ in "HTTP 400" thay vì lý do thật (quá hạn, mã quá dài...).
 */
import { MeetApiError } from "./api";
import { meetErrorMessage } from "./error-message";
import { HAS_VIETNAMESE_DIACRITICS, translateApiErrorMessage } from "@/lib/error-messages";

export const LANGUAGE_UNSUPPORTED_MESSAGE = "Ngôn ngữ này chưa hỗ trợ chạy thử và chấm tự động.";
export const JUDGE_UNAVAILABLE_MESSAGE = "Máy chấm đang không sẵn sàng. Bài nộp chưa được tính, hãy thử lại.";
const RATE_LIMIT_MESSAGE = "Bạn thao tác quá nhiều lần, vui lòng đợi một chút rồi thử lại";

export function codeJudgeErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof MeetApiError)) return meetErrorMessage(err, fallback);
  if (err.bodyCode === "ERR_LANGUAGE_UNSUPPORTED") return LANGUAGE_UNSUPPORTED_MESSAGE;
  if (err.status === 503 || err.bodyCode === "JUDGE_UNAVAILABLE") {
    return err.code || JUDGE_UNAVAILABLE_MESSAGE;
  }
  if (err.status >= 400 && err.status < 500) {
    // Câu tiếng Việt của máy chủ là lý do thật: ưu tiên `body.message`, rồi `body.error`.
    const serverText = [err.code, err.message].find((t) => t && HAS_VIETNAMESE_DIACRITICS.test(t));
    if (serverText) return serverText;
    if (err.status === 429) return RATE_LIMIT_MESSAGE;
    const raw = err.code || (/^HTTP \d+$/.test(err.message) ? undefined : err.message);
    return translateApiErrorMessage(err.status, err.bodyCode, raw, fallback);
  }
  return meetErrorMessage(err, fallback);
}
