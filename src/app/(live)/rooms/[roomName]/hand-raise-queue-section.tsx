"use client";

import { Hand, Megaphone, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HandRaiseQueue } from "./hand-raise-queue";

interface HandRaiseQueueSectionProps {
  queue: HandRaiseQueue;
  /** Chỉ host (giữ nguồn sự thật của hàng) gọi/hạ được; người điều hành khác chỉ xem. */
  canAct: boolean;
  onCallOn: (identity: string) => void;
  onLower: (identity: string) => void;
  onClear: () => void;
}

/** Hàng chờ giơ tay theo thứ tự giơ: gọi phát biểu, hạ tay từng người hoặc xoá cả hàng. */
export function HandRaiseQueueSection({ queue, canAct, onCallOn, onLower, onClear }: HandRaiseQueueSectionProps) {
  return (
    <section aria-label="Hàng chờ giơ tay" data-testid="hand-queue" className="border-b border-border px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          <Hand size={16} aria-hidden="true" />
          Giơ tay ({queue.length})
        </h3>
        {canAct && queue.length > 0 && (
          <Button type="button" variant="ghost" size="sm" className="h-auto min-h-8 gap-1 px-2 text-xs" onClick={onClear}>
            <Trash2 size={14} aria-hidden="true" />
            Hạ tất cả
          </Button>
        )}
      </div>
      {queue.length === 0 ? (
        <p className="text-xs text-muted-foreground">Chưa có ai giơ tay.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1 p-0">
          {queue.map((entry, index) => (
            <li key={entry.identity} className="flex items-center gap-2 text-sm" data-testid="hand-queue-item">
              <span className="w-5 text-right text-xs font-semibold text-muted-foreground" aria-hidden="true">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate" title={entry.name}>
                {entry.name}
              </span>
              {canAct && (
                <>
                  <Button type="button" size="sm" className="h-auto min-h-8 gap-1 px-2 text-xs" onClick={() => onCallOn(entry.identity)} aria-label={`Gọi ${entry.name} phát biểu`}>
                    <Megaphone size={14} aria-hidden="true" />
                    Gọi
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onLower(entry.identity)} aria-label={`Hạ tay ${entry.name}`}>
                    <X size={14} aria-hidden="true" />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
