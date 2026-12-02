"use client";

import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIntakeSubscription, useSubscribeIntake } from "@/hooks/queries/use-course-intake";
import { useAuthStore } from "@/stores/auth.store";

const BAR_LABEL = "Nhận thông báo khai giảng";

/**
 * Thanh cố định ở đáy mobile cho khoá học theo lớp chưa có lớp mở (thay thanh "Mua ngay", vốn ẩn ở trạng thái này):
 * nút đăng ký nhận thông báo nằm trong thẻ giá cuối trang nên người xem ở đầu trang không có hành động nào.
 * Cùng vị trí/z-index với thanh mua (trên thanh điều hướng nổi, dưới hộp thoại). Cùng truy vấn với CourseIntakePanel
 * nên không gọi thêm request; chỉ thị trạng thái đăng ký, việc huỷ vẫn ở thẻ giá.
 * Khách bấm sẽ sang đăng nhập rồi quay lại đúng khoá học. Backend chưa có endpoint (null) hoặc lỗi tải thì không hiện thanh
 * (khối trong thẻ giá đã có lời báo và nút thử lại).
 */
export function CourseIntakeMobileBar({ courseId, courseSlug }: { courseId: string; courseSlug: string }) {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isSessionPending = useAuthStore((s) => !s.isAuthenticated && s.sessionStatus === "checking");
  const query = useIntakeSubscription(courseId, isAuthenticated);
  const subscribe = useSubscribeIntake(courseId);

  const goToLogin = () => router.push(`/login?redirect=${encodeURIComponent(`/courses/${courseSlug}`)}`);

  function renderAction() {
    if (!isAuthenticated) {
      return (
        <Button size="sm" className="shrink-0 gap-1.5" onClick={goToLogin} isLoading={isSessionPending} disabled={isSessionPending}>
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          {BAR_LABEL}
        </Button>
      );
    }
    if (query.data === null || (query.data === undefined && query.isError)) return null;
    if (query.data === undefined) {
      return (
        <Button size="sm" className="shrink-0" disabled>
          Đang kiểm tra…
        </Button>
      );
    }
    if (query.data) {
      return (
        <p role="status" className="flex items-center gap-2 text-sm font-medium text-primary-900 dark:text-primary-200">
          <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
          Đã đăng ký nhận thông báo khai giảng
        </p>
      );
    }
    return (
      <Button
        size="sm"
        className="shrink-0 gap-1.5"
        onClick={() => subscribe.mutate()}
        isLoading={subscribe.isPending}
        disabled={subscribe.isPending}
      >
        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
        {BAR_LABEL}
      </Button>
    );
  }

  const action = renderAction();
  if (!action) return null;

  return (
    <div
      data-testid="mobile-intake-bar"
      className="fixed bottom-[5.5rem] left-2 right-2 z-40 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-2 shadow-md sm:left-4 sm:right-4 lg:hidden"
    >
      {query.data ? (
        action
      ) : (
        <>
          <p className="min-w-0 text-sm font-medium text-foreground">Khoá học chưa mở lớp</p>
          {action}
        </>
      )}
    </div>
  );
}
