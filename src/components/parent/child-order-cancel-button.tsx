"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useParentCancelChildOrder } from "@/hooks/queries/use-parent-tuition";

/**
 * "Huỷ đơn" cho đơn phụ huynh ĐANG XEM đã tự mua cho con (backend: POST .../orders/:orderId/cancel; con không huỷ được
 * đơn đó). Bấm hai bước để tránh huỷ nhầm.
 */
export function ChildOrderCancelButton({ childId, orderId }: { childId: string; orderId: string }) {
  const cancel = useParentCancelChildOrder(childId);
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <Button variant="outline" onClick={() => setConfirming(true)}>
        Huỷ đơn
      </Button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-foreground dark:text-gray-200" role="group" aria-label="Xác nhận huỷ đơn">
      Huỷ đơn này?
      <Button variant="outline" size="sm" onClick={() => setConfirming(false)} disabled={cancel.isPending}>
        Không
      </Button>
      <Button
        size="sm"
        className="bg-red-600 text-white hover:bg-red-700"
        onClick={() => cancel.mutate(orderId, { onSettled: () => setConfirming(false) })}
        isLoading={cancel.isPending}
      >
        Xác nhận huỷ
      </Button>
    </div>
  );
}
