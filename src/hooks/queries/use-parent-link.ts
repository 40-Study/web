import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  parentLinkService,
  type CreateLinkRequestDTO,
  type LinkedParent,
  type ParentViewPermissions,
} from "@/services/parent-link.service";
import { authKeys } from "@/hooks/queries/use-auth";
import { parentDashboardKeys } from "@/hooks/queries/use-parent-dashboard";
import { invitationKeys } from "@/hooks/queries/use-invitation";
import { ApiError, RateLimitError } from "@/lib/errors";

export const parentLinkKeys = {
  all: ["parent-link"] as const,
  sent: () => [...parentLinkKeys.all, "sent"] as const,
  incoming: () => [...parentLinkKeys.all, "incoming"] as const,
  parents: () => [...parentLinkKeys.all, "parents"] as const,
};

/** Câu 429 riêng cho thao tác GỬI yêu cầu (hạn mức theo tài khoản và theo thiết bị). */
export const LINK_REQUEST_RATE_LIMIT_MESSAGE =
  "Bạn đã gửi quá nhiều yêu cầu liên kết. Vui lòng thử lại sau.";

/**
 * Thông điệp lỗi hiển thị cho người dùng. Backend trả `message` tiếng Việt (envelope
 * {"message","code"}); riêng 429 thì api-client bỏ body và thay bằng câu tiếng Anh chung, nên
 * dịch tại đây. Câu 429 mặc định là câu chung; nơi gửi yêu cầu truyền câu riêng (review #38 W5).
 */
export function parentLinkErrorMessage(
  error: unknown,
  fallback: string,
  rateLimitMessage = "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.",
): string {
  // 429 có code nghiệp vụ (vd. LINK_REQUEST_DAILY_LIMIT, khoá 24 giờ): giữ câu backend để phụ huynh biết đây là hạn mức
  // theo ngày (Q11-PG-01 cùng lớp lỗi). Chỉ 429 limiter thuần (code RATE_LIMIT) mới dùng câu chung (Q11 #149 M1).
  if (error instanceof RateLimitError) return error.code !== "RATE_LIMIT" ? error.message : rateLimitMessage;
  if (error instanceof ApiError && error.status < 500 && error.message) return error.message;
  return fallback;
}

export function useSentLinkRequests(enabled = true) {
  return useQuery({ queryKey: parentLinkKeys.sent(), queryFn: parentLinkService.listSent, enabled });
}

export function useIncomingLinkRequests(enabled = true) {
  return useQuery({ queryKey: parentLinkKeys.incoming(), queryFn: parentLinkService.listIncoming, enabled });
}

export function useLinkedParents(enabled = true) {
  return useQuery({ queryKey: parentLinkKeys.parents(), queryFn: parentLinkService.listLinkedParents, enabled });
}

export function useCreateLinkRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateLinkRequestDTO) => parentLinkService.create(body),
    onSuccess: () => {
      toast.success("Đã gửi yêu cầu liên kết. Con cần đăng nhập và xác nhận.");
      qc.invalidateQueries({ queryKey: parentLinkKeys.sent() });
    },
    // Lỗi hiển thị ngay trong form (xem LinkChildForm): vô hiệu toast mặc định của query-client,
    // nếu không 404 "không tìm thấy học sinh" hiện hai lần (G-08, QA3 261104).
    onError: () => {},
  });
}

export function useCancelLinkRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string) => parentLinkService.cancel(requestId),
    onSuccess: () => {
      toast.success("Đã huỷ yêu cầu liên kết.");
      qc.invalidateQueries({ queryKey: parentLinkKeys.sent() });
    },
    onError: (e) => toast.error(parentLinkErrorMessage(e, "Không huỷ được yêu cầu, vui lòng thử lại.")),
  });
}

export function useRespondLinkRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, action }: { requestId: string; action: "accept" | "reject" }) =>
      parentLinkService.respond(requestId, action),
    onSuccess: (_data, { action }) => {
      toast.success(action === "accept" ? "Đã xác nhận liên kết với phụ huynh." : "Đã từ chối yêu cầu liên kết.");
      qc.invalidateQueries({ queryKey: parentLinkKeys.incoming() });
      qc.invalidateQueries({ queryKey: parentLinkKeys.parents() });
    },
    onError: (e) => toast.error(parentLinkErrorMessage(e, "Không xử lý được yêu cầu, vui lòng thử lại.")),
  });
}

export function useUnlinkChild() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (childId: string) => parentLinkService.unlinkChild(childId),
    onSuccess: () => {
      toast.success("Đã huỷ liên kết với con.");
      qc.invalidateQueries({ queryKey: authKeys.children() });
      // Bỏ cache dữ liệu con: sau khi huỷ, backend đã từ chối mọi API xem dữ liệu con.
      qc.removeQueries({ queryKey: parentDashboardKeys.all });
      qc.invalidateQueries({ queryKey: parentLinkKeys.sent() });
    },
    onError: (e) => toast.error(parentLinkErrorMessage(e, "Không huỷ được liên kết, vui lòng thử lại.")),
  });
}

export function useUnlinkParent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (parentId: string) => parentLinkService.unlinkParent(parentId),
    onSuccess: () => {
      toast.success("Đã huỷ liên kết với phụ huynh.");
      qc.invalidateQueries({ queryKey: parentLinkKeys.parents() });
      // Backend thu hồi luôn lời mời và huỷ yêu cầu còn chờ của cặp này (review #81 MAJOR-2) —
      // làm mới cả hai danh sách, kẻo thẻ "yêu cầu đến" còn hiện yêu cầu đã bị huỷ (#38 vòng 2, W-b).
      qc.invalidateQueries({ queryKey: invitationKeys.sent() });
      qc.invalidateQueries({ queryKey: parentLinkKeys.incoming() });
    },
    onError: (e) => toast.error(parentLinkErrorMessage(e, "Không huỷ được liên kết, vui lòng thử lại.")),
  });
}

/**
 * Học sinh bật/tắt quyền xem của một phụ huynh. Cập nhật lạc quan: công tắc đổi ngay trong cache
 * danh sách phụ huynh; backend từ chối thì trả ĐÚNG các quyền vừa đổi về giá trị cũ (không ghi đè
 * cả dòng, để một lần bật/tắt khác đang chạy của cùng phụ huynh không bị mất) và báo lỗi.
 */
export function useUpdateParentPermissions() {
  const qc = useQueryClient();
  const patchParent = (parentId: string, permissions: Partial<ParentViewPermissions>) =>
    qc.setQueryData<LinkedParent[]>(parentLinkKeys.parents(), (list) =>
      list?.map((p) => (p.id === parentId ? { ...p, ...permissions } : p)),
    );

  return useMutation({
    mutationFn: ({ parentId, permissions }: { parentId: string; permissions: Partial<ParentViewPermissions> }) =>
      parentLinkService.updateParentPermissions(parentId, permissions),
    onMutate: async ({ parentId, permissions }) => {
      await qc.cancelQueries({ queryKey: parentLinkKeys.parents() });
      const current = qc.getQueryData<LinkedParent[]>(parentLinkKeys.parents())?.find((p) => p.id === parentId);
      const previous: Partial<ParentViewPermissions> = {};
      if (current) {
        for (const key of Object.keys(permissions) as (keyof ParentViewPermissions)[]) previous[key] = current[key];
      }
      patchParent(parentId, permissions);
      return { previous };
    },
    // Không toast khi thành công: công tắc đã đổi ngay là đủ phản hồi; chỉ báo khi thất bại.
    onError: (e, { parentId }, context) => {
      if (context) patchParent(parentId, context.previous);
      toast.error(parentLinkErrorMessage(e, "Không cập nhật được quyền xem, vui lòng thử lại."));
      // Lấy lại trạng thái thật từ backend (vd liên kết đã bị huỷ ở thiết bị khác).
      qc.invalidateQueries({ queryKey: parentLinkKeys.parents() });
    },
  });
}
