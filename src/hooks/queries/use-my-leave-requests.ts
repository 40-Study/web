/**
 * Đơn xin nghỉ của chính giảng viên (/teacher/leave-requests, hộp "Xin nghỉ buổi này" ở lịch giảng dạy). Lỗi nghiệp vụ không
 * toast ở đây: nơi gọi (dialog / trang) hiện đúng chỗ và đúng câu bằng `describeMyLeaveError`.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  teacherLeaveRequestService,
  type CreateTeacherLeaveRequestDTO,
  type MyLeaveFilter,
} from "@/services/teacher-leave-request.service";

export const myLeaveKeys = {
  all: ["my-leave-requests"] as const,
  list: (filter: MyLeaveFilter) => [...myLeaveKeys.all, "list", filter] as const,
};

export function useMyLeaveRequests(filter: MyLeaveFilter) {
  return useQuery({
    queryKey: myLeaveKeys.list(filter),
    queryFn: () => teacherLeaveRequestService.list(filter),
    placeholderData: keepPreviousData,
  });
}

/** Gửi / rút đơn đều làm mới danh sách đơn (kể cả khi lỗi: đơn có thể đã đổi trạng thái ở nơi khác). */
export function useCreateMyLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateTeacherLeaveRequestDTO) => teacherLeaveRequestService.create(data),
    onSettled: () => qc.invalidateQueries({ queryKey: myLeaveKeys.all }),
  });
}

export function useCancelMyLeaveRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => teacherLeaveRequestService.cancel(id),
    onSettled: () => qc.invalidateQueries({ queryKey: myLeaveKeys.all }),
  });
}
