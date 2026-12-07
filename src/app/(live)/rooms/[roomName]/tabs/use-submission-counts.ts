'use client';

/**
 * Số bài nộp của từng bài đã công bố trong bảng giao bài của giảng viên (phòng live).
 *
 * Backend đếm mọi bài nộp của bài (`total` của GET /submissions/assignment/:id) bất kể loại: code, trắc nghiệm hay tự luận.
 * Học viên nộp SAU khi bảng đã mở, nên số phải được hỏi lại định kỳ; một lần hỏi duy nhất lúc mở bảng luôn hiện 0 cho tới
 * khi mở lại. Lần hỏi lỗi giữ nguyên số đã có (không ghi 0), vì 0 là một số liệu thật chứ không phải "không biết".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/meet/api';

export const SUBMISSION_COUNT_REFRESH_MS = 15_000;

export function useSubmissionCounts(publishedIds: string[]): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const idsKey = publishedIds.join(',');
  const aliveRef = useRef(true);

  const refresh = useCallback(async (ids: string[]) => {
    const results = await Promise.all(
      ids.map(async (id): Promise<[string, number] | null> => {
        try {
          const res = await api.get<{ data?: unknown[]; total?: number }>(`/submissions/assignment/${id}?page_size=1`);
          return [id, res.total ?? res.data?.length ?? 0];
        } catch {
          return null;
        }
      }),
    );
    if (!aliveRef.current) return;
    const fresh = results.filter((r): r is [string, number] => r !== null);
    if (fresh.length > 0) setCounts((prev) => ({ ...prev, ...Object.fromEntries(fresh) }));
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    const ids = idsKey ? idsKey.split(',') : [];
    if (ids.length === 0) return;
    void refresh(ids);
    const timer = setInterval(() => void refresh(ids), SUBMISSION_COUNT_REFRESH_MS);
    return () => {
      aliveRef.current = false;
      clearInterval(timer);
    };
  }, [idsKey, refresh]);

  return counts;
}
