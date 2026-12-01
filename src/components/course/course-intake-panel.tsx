"use client";

import { useRouter } from "next/navigation";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/components/common/retry-button";
import { useIntakeSubscription, useSubscribeIntake, useUnsubscribeIntake } from "@/hooks/queries/use-course-intake";
import { useAuthStore } from "@/stores/auth.store";

export const NO_OPEN_CLASS_TITLE = "Khoá học chưa mở lớp";
const SUBSCRIBE_LABEL = "Đăng ký nhận thông báo khai giảng";
const SUBSCRIBED_LABEL = "Đã đăng ký nhận thông báo khai giảng";
// Nút lg mặc định `whitespace-nowrap` + h-12: nhãn dài làm cột rộng quá màn 390px (tràn 16px). Cho xuống dòng, cao theo nội dung.
const WRAPPING_BUTTON = "w-full gap-2 h-auto min-h-[3rem] whitespace-normal px-4 py-3 text-center";

/**
 * Khối thay cho nút mua của khoá học theo lớp chưa có lớp mở còn chỗ (contract course-delivery-mode, Web mục 2): báo "chưa mở lớp"
 * và cho đăng ký / huỷ nhận thông báo khai giảng. Khách bấm sẽ sang đăng nhập rồi quay lại đúng khoá học.
 * Backend chưa có endpoint (GET 404) thì chỉ còn lời báo, không có nút (web không hứa thứ backend không làm được).
 */
export function CourseIntakePanel({ courseId, courseSlug }: { courseId: string; courseSlug: string }) {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isSessionPending = useAuthStore((s) => !s.isAuthenticated && s.sessionStatus === "checking");
  const query = useIntakeSubscription(courseId, isAuthenticated);
  const subscribe = useSubscribeIntake(courseId);
  const unsubscribe = useUnsubscribeIntake(courseId);

  const goToLogin = () => router.push(`/login?redirect=${encodeURIComponent(`/courses/${courseSlug}`)}`);

  function renderAction() {
    if (!isAuthenticated) {
      return (
        <Button className={WRAPPING_BUTTON} size="lg" onClick={goToLogin} isLoading={isSessionPending} disabled={isSessionPending}>
          <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
          {SUBSCRIBE_LABEL}
        </Button>
      );
    }
    if (query.data === null) return null;
    if (query.data === undefined) {
      if (!query.isError) {
        return (
          <Button className="w-full" size="lg" disabled>
            Đang kiểm tra…
          </Button>
        );
      }
      return (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <p>Không kiểm tra được trạng thái đăng ký.</p>
          <RetryButton onRetry={() => query.refetch()} />
        </div>
      );
    }
    if (query.data) {
      return (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-primary-50 px-3 py-2 text-sm text-primary-900 dark:bg-primary-500/10 dark:text-primary-200">
          <p role="status" className="flex min-w-0 items-center gap-2 font-medium">
            <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
            {SUBSCRIBED_LABEL}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 gap-1"
            aria-label="Huỷ đăng ký nhận thông báo khai giảng"
            onClick={() => unsubscribe.mutate()}
            isLoading={unsubscribe.isPending}
            disabled={unsubscribe.isPending}
          >
            <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
            Huỷ
          </Button>
        </div>
      );
    }
    return (
      <Button
        className={WRAPPING_BUTTON}
        size="lg"
        onClick={() => subscribe.mutate()}
        isLoading={subscribe.isPending}
        disabled={subscribe.isPending}
      >
        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
        {SUBSCRIBE_LABEL}
      </Button>
    );
  }

  return (
    <div data-testid="course-intake-panel" className="space-y-3">
      <div>
        <p className="font-semibold text-foreground">{NO_OPEN_CLASS_TITLE}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Khoá học này học theo lớp và chỉ bán khi có lớp đang mở còn chỗ. Hãy đăng ký để được báo khi giáo viên mở lớp.
        </p>
      </div>
      {renderAction()}
    </div>
  );
}
