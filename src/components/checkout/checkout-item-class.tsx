import Link from "next/link";
import type { ClassPickStatus } from "@/lib/class-selection";
import { isCohortCourse } from "@/lib/course-delivery-mode";
import type { CartItem } from "@/services/cart.service";
import type { OpenClass } from "@/services/open-class.service";
import { CheckoutClassSummary } from "./checkout-class-summary";

/** Lớp đã chọn của một dòng ở /checkout: chỉ đọc, đổi lớp ở giỏ hàng. */
export function CheckoutItemClass({
  item,
  status,
  openClass,
}: {
  item: CartItem;
  status: ClassPickStatus;
  /** Chi tiết lớp đã chọn (lịch học, buổi tới) từ danh sách lớp mở của khoá, nếu đã có. */
  openClass?: OpenClass | null;
}) {
  if (status === "no-open-class") {
    return (
      <p className="mt-0.5 text-sm text-amber-900">
        Khoá học chưa mở lớp.{" "}
        <Link href={`/courses/${item.course?.slug || item.course_id}`} className="font-medium underline">
          Xem khoá học
        </Link>
      </p>
    );
  }
  if (status === "needs-pick") {
    return (
      <p className="mt-0.5 text-sm text-amber-900">
        Chưa chọn lớp.{" "}
        <Link href="/cart" className="font-medium underline">
          Chọn lớp
        </Link>
      </p>
    );
  }
  if (status === "invalid") {
    return (
      <p className="mt-0.5 text-sm text-amber-900">
        Lớp {item.class_name ?? "đã chọn"} đã hết chỗ hoặc không còn mở.{" "}
        <Link href="/cart" className="font-medium underline">
          Chọn lớp khác
        </Link>
      </p>
    );
  }
  // Khoá tự học không có lớp: không hiện lớp cũ còn sót trên dòng giỏ.
  if (!item.class_name || !isCohortCourse(item.course?.delivery_mode)) return null;
  return <CheckoutClassSummary className={item.class_name} openClass={openClass} />;
}
