"use client";

/**
 * Sau khi phụ huynh tạo đơn cho con: mở ngay phiên chuyển khoản (cùng luồng "Thanh toán hộ" ở tab Học phí, cùng quy tắc
 * Idempotency-Key của `usePayOnBehalf`) và hiện `ChildOrderPaymentDialog`. Lỗi mở phiên hiện ngay trong hộp nhỏ, kèm
 * "Thử lại" khi lỗi tạm; đơn vẫn nằm ở tab Học phí của con để trả sau.
 */

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChildOrderPaymentDialog } from "./child-order-payment-dialog";
import { usePayOnBehalf } from "./use-pay-on-behalf";

export function ChildOrderPayLauncher({
  childId,
  orderId,
  onClose,
}: {
  childId: string;
  orderId: string;
  onClose: () => void;
}) {
  const pay = usePayOnBehalf(childId, orderId);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    pay.start();
    // Chỉ mở phiên MỘT lần khi gắn: lần sau là "Thử lại" (cùng key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (pay.intent) {
    return (
      <ChildOrderPaymentDialog
        childId={childId}
        orderId={orderId}
        intent={pay.intent}
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Thanh toán đơn cho con</DialogTitle>
          <DialogDescription>Đơn đã được tạo. Bạn cũng có thể thanh toán sau ở tab Học phí của con.</DialogDescription>
        </DialogHeader>
        {pay.error ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {pay.error.message}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Đóng
              </Button>
              {pay.error.canRetry && (
                <Button onClick={pay.retry} disabled={pay.isPending}>
                  Thử lại
                </Button>
              )}
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Đang mở thông tin chuyển khoản…
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
