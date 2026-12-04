"use client";

/**
 * "Mua cho con": phụ huynh chọn con (nếu chưa cố định), chọn lớp với khoá học theo lớp, nhập mã giảm giá (xét theo con),
 * rồi tạo đơn qua POST /parent/children/:id/orders. Đơn thuộc về con: thanh toán tiếp bằng luồng "Thanh toán hộ"
 * (`ChildOrderPayLauncher`), đơn 0đ ghi danh con ngay. Dùng ở trang khoá học, tab Học phí và Khoá gợi ý của con.
 *
 * Idempotency-Key: một key cho một lần mở hộp và các lần thử lại sau lỗi tạm (mạng/5xx: gửi lại trả đúng đơn đã tạo).
 * Lỗi nghiệp vụ (đã học, trùng lịch, lớp đầy...) không tạo đơn nên lần bấm sau dùng key mới.
 */

import { useEffect, useId, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useChildren } from "@/hooks/queries/use-auth";
import { useOpenClasses } from "@/hooks/queries/use-class-selection";
import { useParentCreateChildOrder } from "@/hooks/queries/use-parent-tuition";
import { pickableClasses } from "@/lib/class-selection";
import type { DeliveryMode } from "@/lib/course-delivery-mode";
import { ApiError } from "@/lib/errors";
import { formatCurrency } from "@/lib/utils";
import { parentTuitionErrorMessage } from "@/services/parent-tuition.service";
import { ChildClassPickField } from "./child-class-pick-field";
import { ChildOrderPayLauncher } from "./child-order-pay-launcher";
import { ChildPicker } from "./child-picker";
import { isTransientPaymentError } from "./use-pay-on-behalf";
import { Label } from "@/components/ui/label";

export interface BuyForChildCourse {
  id: string;
  title: string;
  price: number;
  deliveryMode?: DeliveryMode;
}

/** Mã lỗi làm lựa chọn lớp hiện tại không còn dùng được: bỏ chọn và tải lại danh sách lớp. */
const CLASS_RESET_CODES = new Set(["CLASS_FULL", "CLASS_NOT_OPEN", "ERR_SCHEDULE_CONFLICT", "ERR_CLASS_REQUIRED"]);

export function ParentBuyForChildDialog({
  open,
  onOpenChange,
  course,
  childId: fixedChildId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course: BuyForChildCourse;
  /** Cố định con (tab của một con): không hiện chọn con. */
  childId?: string;
}) {
  const ids = useId();
  const children = useChildren();
  const childList = children.data?.children ?? [];
  const [pickedChild, setPickedChild] = useState<string>("");
  const childId = fixedChildId ?? (pickedChild || (childList.length === 1 ? childList[0].id : ""));

  const isCohort = course.deliveryMode === "cohort";
  const classesQuery = useOpenClasses(open && isCohort ? course.id : "");
  const openClasses = Array.isArray(classesQuery.data) ? pickableClasses(classesQuery.data) : [];
  const [classId, setClassId] = useState<string | null>(null);
  const pickedClass = openClasses.find((c) => c.id === classId) ?? null;

  const [coupon, setCoupon] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<{ childId: string; orderId: string } | null>(null);
  const keyRef = useRef(uuidv4());
  const create = useParentCreateChildOrder(childId);

  // Mở lại hộp = lần mua mới: key mới, xoá lỗi cũ.
  useEffect(() => {
    if (open) {
      keyRef.current = uuidv4();
      setError(null);
    }
  }, [open]);

  const needsClass = isCohort && !pickedClass;
  const canSubmit = !!childId && !needsClass && !create.isPending;

  const submit = () => {
    if (!canSubmit) return;
    setError(null);
    create.mutate(
      {
        idempotencyKey: keyRef.current,
        body: {
          course_ids: [course.id],
          ...(pickedClass ? { class_selections: [{ course_id: course.id, class_id: pickedClass.id }] } : {}),
          ...(coupon.trim() ? { coupon_code: coupon.trim() } : {}),
        },
      },
      {
        onSuccess: (order) => {
          onOpenChange(false);
          if (order.status === "completed" || Number(order.total_amount) <= 0) {
            toast.success("Đã mua khoá học cho con. Con đã được ghi danh.");
            return;
          }
          setPayFor({ childId, orderId: order.id });
        },
        onError: (err) => {
          if (!isTransientPaymentError(err)) keyRef.current = uuidv4();
          if (err instanceof ApiError && CLASS_RESET_CODES.has(err.code)) {
            setClassId(null);
            void classesQuery.refetch();
          }
          setError(parentTuitionErrorMessage(err, "Chưa tạo được đơn cho con, vui lòng thử lại."));
        },
      }
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Mua cho con</DialogTitle>
            <DialogDescription>
              {course.title} · {course.price > 0 ? formatCurrency(course.price) : "Miễn phí"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {!fixedChildId && (
              <ChildPicker
                id={`${ids}-child`}
                loading={children.isLoading}
                childList={childList}
                value={childId}
                onChange={setPickedChild}
              />
            )}

            {isCohort && (
              <ChildClassPickField
                groupName={`${ids}-class`}
                query={classesQuery}
                classes={openClasses}
                value={classId}
                onChange={setClassId}
              />
            )}

            {course.price > 0 && (
              <Label className="block leading-normal space-y-1 text-sm font-medium text-foreground">
                Mã giảm giá (nếu có)
                <Input
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                  className="font-normal"
                  placeholder="Mã áp dụng theo tài khoản của con"
                  autoComplete="off"
                />
              </Label>
            )}

            {error && (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={create.isPending}>
                Huỷ
              </Button>
              <Button className="flex-1" onClick={submit} disabled={!canSubmit} isLoading={create.isPending} loadingText="Đang tạo đơn…">
                {course.price > 0 ? "Tạo đơn và thanh toán" : "Đăng ký cho con"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {payFor && <ChildOrderPayLauncher childId={payFor.childId} orderId={payFor.orderId} onClose={() => setPayFor(null)} />}
    </>
  );
}
