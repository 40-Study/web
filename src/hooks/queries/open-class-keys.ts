import type { QueryClient } from "@tanstack/react-query";

/** Query key của danh sách lớp đang mở theo khoá (tách riêng để use-cart / use-courses invalidate được mà không import vòng). */
export const openClassKeys = {
  all: ["open-classes"] as const,
  course: (courseId: string) => [...openClassKeys.all, courseId] as const,
};

/** Query key của "lớp của tôi trong khoá" (GET /courses/:id/my-class). */
export const myClassKeys = {
  all: ["my-class"] as const,
  course: (courseId: string) => [...myClassKeys.all, courseId] as const,
  /** Danh sách mọi lớp của học viên (GET /me/classes), trang "Lớp của tôi". */
  mine: ["my-class", "mine"] as const,
};

/** Tiền tố key chi tiết khoá (`courseKeys.detail(slug)` trong use-courses dựng từ đây): đặt ở file này để không import vòng. */
export const courseDetailKeyPrefix = ["courses", "detail"] as const;

/** Gốc key giỏ hàng (`cartKeys.all` trong use-cart dựng từ đây): đặt ở file này để không import vòng. */
export const cartKeyRoot = ["cart"] as const;

/**
 * Sau khi ghi danh (thanh toán xong, đơn 0đ, đăng ký miễn phí) học viên có thể vừa được xếp lớp: làm mới số chỗ và
 * "lớp của tôi" để trang khoá / "Khoá học của tôi" không còn hiện "Chờ xếp lớp" theo cache 30 giây; cùng lúc tải lại chi tiết khoá
 * và giỏ hàng.
 */
export function invalidateAfterEnrollment(qc: QueryClient, courseIds?: string[]) {
  // Số học viên ở đầu trang khoá ("N học viên") vừa tăng: tải lại chi tiết khoá (key theo slug nên làm mới mọi khoá đang cache).
  qc.invalidateQueries({ queryKey: courseDetailKeyPrefix });
  // Backend gỡ khoá vừa ghi danh khỏi giỏ (ghi danh miễn phí, đơn hoàn tất): tải lại giỏ + "đã trong giỏ" để số trên icon giỏ,
  // dropdown và /cart không còn giữ khoá đó theo cache 30 giây.
  qc.invalidateQueries({ queryKey: cartKeyRoot });
  if (!courseIds || courseIds.length === 0) {
    qc.invalidateQueries({ queryKey: openClassKeys.all });
    qc.invalidateQueries({ queryKey: myClassKeys.all });
    return;
  }
  for (const id of courseIds) {
    qc.invalidateQueries({ queryKey: openClassKeys.course(id) });
    qc.invalidateQueries({ queryKey: myClassKeys.course(id) });
  }
  // Danh sách mọi lớp của học viên ("Lớp của tôi") cũng đổi khi vừa được xếp vào lớp.
  qc.invalidateQueries({ queryKey: myClassKeys.mine });
}
