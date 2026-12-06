import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatVnDateTime } from "@/lib/vn-datetime";
import type { OrderItem } from "@/services/order.service";

/** Dòng nào của đơn có kết quả xếp lớp (khoá học theo lớp, backend mới). Khoá tự học / backend cũ: không có. */
export function hasClassPlacement(item: OrderItem): boolean {
  return Boolean(item.class_placement);
}

function firstSessionText(item: OrderItem): string {
  return item.first_session_at ? `, buổi đầu tiên ${formatVnDateTime(item.first_session_at)}` : "";
}

/**
 * Câu báo kết quả xếp lớp của MỘT dòng đơn đã thanh toán:
 * - `assigned`: vào đúng lớp đã chọn, kèm buổi đầu và nút "Vào lớp".
 * - `reassigned`: lớp đã chọn vừa đầy, được xếp sang lớp khác (nêu rõ để người mua không ngạc nhiên).
 * - `pending`: chưa có lớp, giáo viên sẽ liên hệ (không hứa "học ngay").
 */
export function OrderClassPlacementNotice({ item }: { item: OrderItem }) {
  const placement = item.class_placement;
  if (!placement) return null;
  const className = item.class_name ?? "đã chọn";
  const classHref = item.class_id ? `/my-classes/${item.class_id}` : null;

  if (placement === "pending") {
    return (
      <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" data-placement="pending">
        <p className="font-medium">{item.course_name}</p>
        <p>Đang chờ xếp lớp, giáo viên sẽ liên hệ với bạn.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200" data-placement={placement}>
      <p className="font-medium">{item.course_name}</p>
      {placement === "reassigned" ? (
        <p>
          Lớp bạn chọn đã đầy nên bạn được xếp vào lớp {className}
          {firstSessionText(item)}.
        </p>
      ) : (
        <p>
          Bạn đã vào lớp {className}
          {firstSessionText(item)}.
        </p>
      )}
      {classHref && (
        <Link href={classHref} className="mt-2 block">
          <Button size="sm" variant="outline">
            Vào lớp
          </Button>
        </Link>
      )}
    </div>
  );
}
