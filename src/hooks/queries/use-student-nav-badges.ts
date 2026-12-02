/**
 * Số liệu nhỏ cho điều hướng học viên: số bài cần làm (badge "Bài tập") và có buổi đang live không (chấm trên tab Lịch).
 * Chỉ bật cho vai học viên thật: vai khác gọi các route này sẽ nhận 403.
 */

import { useQuery } from "@tanstack/react-query";
import { fetchMyAssignments } from "@/lib/fetch-my-assignments";
import { classifyAssignment } from "@/lib/assignment-status";
import { hasSubmitted } from "@/lib/assignment-submission";
import { liveSessionKeys } from "@/hooks/queries/use-live-sessions";
import { liveSessionService, type LiveSessionListParams } from "@/services/live-session.service";

/**
 * Cùng key và cùng hàm tải với trang "Bài tập của tôi" (`app/(app)/my-assignments/page.tsx`): một bản cache, trang nộp
 * bài xong làm mới key này thì badge cũng cập nhật.
 */
export const MY_ASSIGNMENTS_QUERY_KEY = ["my-assignments-aggregated"] as const;

/** Bài đang mở mà chưa nộp: cùng cách đếm "đang mở" của trang Bài tập. */
export function useDueAssignmentCount(enabled: boolean): number {
  const { data } = useQuery({
    queryKey: MY_ASSIGNMENTS_QUERY_KEY,
    queryFn: fetchMyAssignments,
    staleTime: 60_000,
    enabled,
  });
  if (!enabled || !data) return 0;
  const now = new Date();
  return data.filter((a) => classifyAssignment(a, now) === "active" && !hasSubmitted(a)).length;
}

const LIVE_NOW_PARAMS: LiveSessionListParams = { status: "live", page_size: 1 };

/** Có buổi livestream của học viên đang diễn ra không. Làm mới mỗi phút để chấm tắt khi buổi kết thúc. */
export function useHasLiveSessionNow(enabled: boolean): boolean {
  const { data } = useQuery({
    queryKey: liveSessionKeys.list(LIVE_NOW_PARAMS),
    queryFn: () => liveSessionService.list(LIVE_NOW_PARAMS),
    refetchInterval: 60_000,
    enabled,
  });
  // Backend trả `data: null` (không phải []) khi không có buổi nào.
  return enabled && (data?.sessions?.length ?? 0) > 0;
}
