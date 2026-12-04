"use client";

/**
 * Nút "Mua cho con" ở các tab của một con (Khoá gợi ý, Học phí). Danh sách gợi ý không có giá/kiểu học nên bấm nút mới tải
 * chi tiết khoá (theo slug, cùng cache trang khoá học) rồi mở hộp mua với con đã cố định.
 */

import { useState } from "react";
import { ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { normalizeDeliveryMode } from "@/lib/course-delivery-mode";
import { useCourseBySlug } from "@/hooks/use-courses";
import { ParentBuyForChildDialog } from "./parent-buy-for-child-dialog";

export function BuyForChildButton({ childId, slug, title }: { childId: string; slug: string; title: string }) {
  const [open, setOpen] = useState(false);
  const course = useCourseBySlug(open ? slug : "");

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="gap-1.5"
        onClick={() => setOpen(true)}
        isLoading={open && course.isLoading}
        aria-label={`Mua khoá ${title} cho con`}
      >
        <ShoppingCart className="h-4 w-4" aria-hidden />
        Mua cho con
      </Button>
      {open && course.isError && (
        <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-400">
          Chưa tải được thông tin khoá học.{" "}
          <Button type="button" variant="link" className="h-auto p-0 text-[length:inherit] font-normal underline" onClick={() => course.refetch()}>
            Thử lại
          </Button>
        </p>
      )}
      {course.data && (
        <ParentBuyForChildDialog
          open={open}
          onOpenChange={setOpen}
          childId={childId}
          course={{ id: String(course.data.id), title: course.data.title, price: course.data.price, deliveryMode: normalizeDeliveryMode(course.data.deliveryMode) }}
        />
      )}
    </>
  );
}
