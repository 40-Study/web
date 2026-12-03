import Link from "next/link";
import { Lock } from "lucide-react";
import { ApiError } from "@/lib/errors";
import { PARTNER_FEE_EXPIRED_CODE } from "@/lib/auth-events";

/** Lỗi 403 `PARTNER_FEE_EXPIRED`: khoá / lớp thuộc giảng viên hoặc trung tâm đang hết hạn phí sàn. */
export function isPartnerFeeExpiredError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 403 && error.code === PARTNER_FEE_EXPIRED_CODE;
}

export const PARTNER_FEE_EXPIRED_MESSAGE =
  "Nội dung này đang tạm khoá vì đơn vị giảng dạy chưa gia hạn phí sàn. Bạn sẽ học tiếp được ngay khi đơn vị gia hạn.";

/**
 * Thông báo cho học viên khi khoá học / lớp thuộc đối tác đang hết hạn phí sàn. Tiến độ và quyền học được giữ nguyên;
 * không phải lỗi của học viên nên không có nút "thử lại" gây hiểu nhầm.
 */
export function PartnerFeeLockedNotice({
  backHref = "/my-courses",
  backLabel = "Về khoá học của tôi",
  title = "Khoá học đang tạm khoá",
}: {
  backHref?: string;
  backLabel?: string;
  title?: string;
}) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-sm"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
        <Lock className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{PARTNER_FEE_EXPIRED_MESSAGE}</p>
      <p className="text-xs text-muted-foreground">Tiến độ học của bạn vẫn được giữ nguyên.</p>
      <Link href={backHref} className="text-sm font-semibold text-primary-600 underline-offset-2 hover:underline dark:text-primary-400">
        {backLabel}
      </Link>
    </div>
  );
}
