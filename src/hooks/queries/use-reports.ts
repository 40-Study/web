import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import {
  reportService,
  CreateReportDTO,
  UpdateReportStatusDTO,
  ReportActionDTO,
  ReportStatus,
  ReportedType,
} from "@/services/report.service";

// ─── Query keys ────────────────────────────────────────────────────────────

export const reportKeys = {
  all: ["reports"] as const,
  list: () => [...reportKeys.all, "list"] as const,
  my: () => [...reportKeys.all, "my"] as const,
  detail: (id: string) => [...reportKeys.all, "detail", id] as const,
};

// ─── Queries ───────────────────────────────────────────────────────────────

export function useMyReports(params?: { page?: number; page_size?: number }) {
  return useQuery({
    queryKey: [...reportKeys.my(), params],
    queryFn: () => reportService.getMyReports(params),
  });
}

export function useAllReports(params?: {
  page?: number;
  page_size?: number;
  status?: ReportStatus;
  reported_type?: ReportedType;
}) {
  return useQuery({
    queryKey: [...reportKeys.list(), params],
    queryFn: () => reportService.list(params),
  });
}

export function useReport(id: string) {
  return useQuery({
    queryKey: reportKeys.detail(id),
    queryFn: () => reportService.getById(id),
    enabled: !!id,
  });
}

// ─── Mutations ─────────────────────────────────────────────────────────────

export function useCreateReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateReportDTO) => reportService.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reportKeys.my() });
      toast.success("Đã gửi báo cáo vi phạm");
    },
    // Trùng báo cáo (400 ERR_REPORT_DUPLICATE) có câu riêng; lỗi khác dùng câu chung theo mã lỗi.
    onError: (error) => {
      toast.error(getErrorMessage(error, "Không thể gửi báo cáo"));
    },
  });
}

export function useUpdateReportStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateReportStatusDTO }) =>
      reportService.updateStatus(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reportKeys.list() });
      toast.success("Đã cập nhật trạng thái báo cáo");
    },
    onError: () => {
      toast.error("Không thể cập nhật trạng thái");
    },
  });
}

export function useDeleteReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => reportService.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reportKeys.my() });
      toast.success("Đã xoá báo cáo");
    },
    onError: () => {
      toast.error("Không thể xoá báo cáo");
    },
  });
}

/**
 * ADM-N4: hành động kiểm duyệt trên đối tượng bị báo cáo. Thông báo thành công/lỗi do nơi gọi đặt (nhãn phụ
 * thuộc hành động). Làm mới danh sách cả khi lỗi: 404/409 nghĩa là đối tượng đã đổi trạng thái hoặc bị xoá.
 */
export function useApplyReportAction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ReportActionDTO }) => reportService.applyAction(id, data),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: reportKeys.list() });
    },
  });
}
