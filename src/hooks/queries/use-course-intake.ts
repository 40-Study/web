/**
 * Hook "nhận thông báo khai giảng" của khoá học theo lớp: trạng thái đăng ký, đăng ký, huỷ.
 * `data` của query: `true`/`false` = đã/chưa đăng ký, `null` = backend không có endpoint (404): UI ẩn nút,
 * `undefined` = chưa đăng nhập / đang tải / lỗi.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { ApiError } from "@/lib/errors";
import { isAlreadyEnrolledError, isHasOpenClassError, isNotCohortError } from "@/lib/course-delivery-mode";
import { courseIntakeService } from "@/services/course-intake.service";
import { courseKeys } from "@/hooks/use-courses";
import { openClassKeys } from "./open-class-keys";

export const intakeKeys = {
  all: ["course-intake"] as const,
  course: (courseId: string) => [...intakeKeys.all, courseId] as const,
};

const INTAKE_STALE_MS = 30_000;

/** `enabled`: chỉ hỏi khi đã đăng nhập (khách chưa có trạng thái nào để đọc, hỏi chỉ bị 401 rồi đá về /login). */
export function useIntakeSubscription(courseId: string, enabled: boolean) {
  return useQuery({
    queryKey: intakeKeys.course(courseId),
    queryFn: () => courseIntakeService.get(courseId),
    enabled: enabled && Boolean(courseId),
    staleTime: INTAKE_STALE_MS,
  });
}

function useIntakeMutation(courseId: string, run: (id: string) => Promise<boolean>, successMessage: string, failureMessage: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => run(courseId),
    onSuccess: (subscribed) => {
      qc.setQueryData(intakeKeys.course(courseId), subscribed);
      toast.success(successMessage);
    },
    onError: (error) => {
      // Trạng thái đã đổi ở phía server: làm mới thứ trang đang dựa vào để nút/khối mua hiện đúng.
      if (isHasOpenClassError(error)) qc.invalidateQueries({ queryKey: openClassKeys.course(courseId) });
      if (isAlreadyEnrolledError(error)) qc.invalidateQueries({ queryKey: courseKeys.enrolled() });
      if (isNotCohortError(error)) qc.invalidateQueries({ queryKey: courseKeys.all });
      // 404: khoá chưa xuất bản / backend chưa có endpoint -> ẩn nút thay vì để bấm lại vô ích.
      if (error instanceof ApiError && error.status === 404) qc.setQueryData(intakeKeys.course(courseId), null);
      toast.error(getErrorMessage(error, failureMessage));
    },
  });
}

export function useSubscribeIntake(courseId: string) {
  return useIntakeMutation(
    courseId,
    courseIntakeService.subscribe,
    "Đã đăng ký nhận thông báo khai giảng",
    "Không thể đăng ký nhận thông báo, vui lòng thử lại"
  );
}

export function useUnsubscribeIntake(courseId: string) {
  return useIntakeMutation(
    courseId,
    courseIntakeService.unsubscribe,
    "Đã huỷ nhận thông báo khai giảng",
    "Không thể huỷ đăng ký, vui lòng thử lại"
  );
}
