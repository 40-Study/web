"use client";

import { Button } from "@/components/ui/button";
import { CODE_VERDICT_LABELS } from "@/components/code-workspace/code-judge-result";
import type { LessonCodeHistoryItem } from "@/services/lesson-code.service";
import { formatVnDateTime } from "@/lib/vn-datetime";

// Bài nộp cũ có thể mang trạng thái không có trong kết quả chấm đồng bộ (route nộp bài cũ qua hàng đợi).
const HISTORY_VERDICT_LABELS: Record<string, string> = {
  ...CODE_VERDICT_LABELS,
  PENDING: "Đang chấm",
  SYSTEM_ERROR: "Lỗi hệ thống",
};

// Chỉ verdict của một lần chấm xong mới có điểm; "đang chấm"/"lỗi hệ thống" không phải 0 điểm.
const isJudged = (status: string) => status in CODE_VERDICT_LABELS;

/** Lịch sử nộp bài của người học cho một bài tập code; mỗi dòng mở lại được mã đã nộp. */
export function LessonCodeHistory({
  items,
  total,
  loading,
  failed,
  disabled,
  onOpen,
}: {
  items: LessonCodeHistoryItem[];
  total: number;
  loading: boolean;
  failed: boolean;
  disabled: boolean;
  onOpen: (item: LessonCodeHistoryItem) => void;
}) {
  return (
    <section aria-label="Lịch sử nộp bài" className="border-t pt-3">
      <h2 className="mb-2 text-sm font-semibold">Lịch sử nộp bài</h2>
      {loading ? (
        <p className="text-xs text-muted-foreground">Đang tải lịch sử nộp bài…</p>
      ) : failed ? (
        <p className="text-xs text-red-700 dark:text-red-300">Không tải được lịch sử nộp bài.</p>
      ) : !items.length ? (
        <p className="text-xs text-muted-foreground">Chưa có bài nộp nào.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="code-history-table">
            <thead>
              <tr>
                <th>KẾT QUẢ</th>
                <th>ĐIỂM</th>
                <th>THỜI GIAN</th>
                <th>NỘP LÚC</th>
                <th>
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td
                    className={
                      item.status === "ACCEPTED"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isJudged(item.status)
                          ? "text-red-500"
                          : "text-muted-foreground"
                    }
                  >
                    {HISTORY_VERDICT_LABELS[item.status] ?? item.status}
                  </td>
                  <td className="font-semibold">
                    {isJudged(item.status) ? `${item.score}/100` : "–"}
                  </td>
                  <td>{item.execution_time_ms == null ? "–" : `${item.execution_time_ms} ms`}</td>
                  <td className="whitespace-nowrap">
                    <time dateTime={item.created_at}>
                      {formatVnDateTime(item.created_at)}
                    </time>
                  </td>
                  <td>
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-[length:inherit] font-normal text-emerald-700 hover:underline dark:text-emerald-300"
                      disabled={disabled}
                      aria-label={`Mở lại mã bài nộp ${item.language} lúc ${formatVnDateTime(item.created_at)}`}
                      onClick={() => onOpen(item)}
                    >
                      Mở lại mã
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {total > items.length && (
            <p className="mt-2 text-xs text-muted-foreground">
              Đang hiện {items.length}/{total} bài nộp gần nhất.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
