import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { classScheduleKeys } from "@/hooks/queries/use-class-schedule";
import { liveSessionKeys } from "@/hooks/queries/use-live-sessions";
import { sessionKeys } from "@/hooks/queries/use-sessions";
import { startClassNowService, type StartClassNowDTO } from "@/services/start-class-now.service";

/** Buổi mới nằm trên lịch ngay: làm mới buổi của lớp, thời khoá biểu và danh sách phiên live. */
export function invalidateAfterStartNow(queryClient: QueryClient, classId: string): void {
  queryClient.invalidateQueries({ queryKey: sessionKeys.sessions(classId) });
  queryClient.invalidateQueries({ queryKey: classScheduleKeys.all });
  queryClient.invalidateQueries({ queryKey: liveSessionKeys.all });
}

/**
 * "Dạy ngay": tạo buổi bắt đầu từ bây giờ và mở phòng. Không toast thành công vì người dùng được chuyển thẳng vào
 * phòng; lỗi để hộp thoại tự hiện tại chỗ (có cả lý do LiveKit).
 */
export function useStartClassNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ classId, data }: { classId: string; data: StartClassNowDTO }) =>
      startClassNowService.start(classId, data),
    onSuccess: (_result, { classId }) => invalidateAfterStartNow(queryClient, classId),
  });
}
