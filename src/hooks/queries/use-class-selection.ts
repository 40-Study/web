/**
 * Hook chọn lớp khi mua khoá: danh sách lớp đang mở (theo khoá) và đổi lớp của dòng giỏ hàng.
 */

import { useMutation, useQuery, useQueries, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { isClassConflictError } from "@/lib/class-selection";
import { cartService } from "@/services/cart.service";
import { openClassService, type OpenClass } from "@/services/open-class.service";
import { myClassService, type MyClassResult } from "@/services/my-class.service";
import { cartKeys } from "./use-cart";
import { myClassKeys, openClassKeys } from "./open-class-keys";

export { openClassKeys, myClassKeys };

/** Số chỗ còn lại đổi theo từng đơn nên không cache lâu; đủ ngắn để chọn lớp xong không thấy số cũ. */
export const OPEN_CLASSES_STALE_MS = 30_000;

const openClassesQuery = (courseId: string) => ({
  queryKey: openClassKeys.course(courseId),
  queryFn: () => openClassService.list(courseId),
  staleTime: OPEN_CLASSES_STALE_MS,
  enabled: Boolean(courseId),
});

/**
 * Lớp đang mở của một khoá. `data`: mảng lớp, `null` khi backend chưa có endpoint/khoá không công khai (ẩn mục lớp),
 * `undefined` khi đang tải hoặc lỗi.
 */
export function useOpenClasses(courseId: string) {
  return useQuery(openClassesQuery(courseId));
}

export interface OpenClassesEntry {
  classes: OpenClass[] | null | undefined;
  isError: boolean;
  isLoading: boolean;
  refetch: () => unknown;
}

/** Lớp đang mở của nhiều khoá (giỏ hàng, checkout, "Khoá học của tôi"). Khoá nào chưa tải thì `classes === undefined`. */
export function useOpenClassesByCourse(courseIds: string[]) {
  return useQueries({
    queries: courseIds.map(openClassesQuery),
    combine: (results) => {
      const byCourse: Record<string, OpenClassesEntry> = {};
      courseIds.forEach((id, index) => {
        const r = results[index];
        byCourse[id] = { classes: r?.data, isError: !!r?.isError, isLoading: !!r?.isLoading, refetch: () => r?.refetch() };
      });
      return { byCourse, isLoading: results.some((r) => r.isLoading) };
    },
  });
}

const myClassQuery = (courseId: string, enabled: boolean) => ({
  queryKey: myClassKeys.course(courseId),
  queryFn: () => myClassService.get(courseId),
  staleTime: OPEN_CLASSES_STALE_MS,
  enabled: enabled && Boolean(courseId),
});

/** Lớp của học viên trong MỘT khoá (cả lớp đã kết thúc). `data`: `undefined` khi tắt/đang tải/lỗi. Chỉ hỏi khi `enabled` (đã ghi danh). */
export function useMyClass(courseId: string, enabled: boolean) {
  return useQuery(myClassQuery(courseId, enabled));
}

/** Lớp của học viên theo nhiều khoá ("Khoá học của tôi"). Khoá chưa tải hoặc lỗi thì `undefined` (chưa biết, không đoán). */
export function useMyClassByCourse(courseIds: string[]) {
  return useQueries({
    queries: courseIds.map((id) => myClassQuery(id, true)),
    combine: (results) => {
      const byCourse: Record<string, MyClassResult | undefined> = {};
      courseIds.forEach((id, index) => {
        byCourse[id] = results[index]?.data;
      });
      return byCourse;
    },
  });
}

/** Tải lại NGAY danh sách lớp của một khoá (bỏ qua cache) và trả dữ liệu mới, dùng sau khi backend báo lớp hết chỗ. */
export function refreshOpenClasses(qc: QueryClient, courseId: string) {
  return qc.fetchQuery({ ...openClassesQuery(courseId), staleTime: 0 });
}

/** PUT /cart/:courseId/class: đổi (hoặc bỏ, `classId = null`) lớp của dòng giỏ hàng. */
export function useSetCartItemClass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ courseId, classId }: { courseId: string; classId: string | null }) =>
      cartService.setClass(courseId, classId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: cartKeys.detail() });
    },
    onError: (error, { courseId }) => {
      if (isClassConflictError(error)) {
        // Số chỗ vừa đổi: tải lại danh sách lớp để thẻ/lựa chọn hiện đúng trạng thái.
        qc.invalidateQueries({ queryKey: openClassKeys.course(courseId) });
      }
      toast.error(getErrorMessage(error, "Không thể đổi lớp"));
    },
  });
}
