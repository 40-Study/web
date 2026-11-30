"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useConversations } from "@/hooks/queries/use-conversations";
import type { TeacherContactKind } from "@/services/teacher-contacts.service";
import type { ContactRowState } from "./teacher-contact-row";

const ROW_SELECTOR = "button[data-contact-row]:not(:disabled)";

/** Chuyển focus tới dòng kế/trước trong danh sách (bỏ qua dòng bị vô hiệu); `from=null` là từ ô tìm. */
export function moveFocus(list: HTMLElement | null, from: HTMLElement | null, step: 1 | -1): HTMLElement | null {
  const rows = Array.from(list?.querySelectorAll<HTMLElement>(ROW_SELECTOR) ?? []);
  const next = rows[(from ? rows.indexOf(from) : -1) + step];
  next?.focus();
  return next ?? null;
}

/** user_id của người kia → hội thoại DM đã có (và cờ chặn nếu danh sách trả về). */
export function useExistingDirects(currentUserId: string): Map<string, ContactRowState> {
  const { data } = useConversations();
  return useMemo(() => {
    const map = new Map<string, ContactRowState>();
    for (const conv of data?.conversations ?? []) {
      if (conv.type !== "DIRECT") continue;
      const other = conv.participants?.find((p) => p.user_id !== currentUserId);
      if (other) map.set(other.user_id, { existingConversationId: conv.id, blocked: conv.is_blocked === true });
    }
    return map;
  }, [data?.conversations, currentUserId]);
}

export function EmptyState({
  kind,
  hasData,
  query,
  onClear,
}: {
  kind: TeacherContactKind;
  /** Có liên hệ ở tab này (hoặc đang lọc) — rỗng là do bộ lọc, không phải do chưa có ai. */
  hasData: boolean;
  query: string;
  onClear: () => void;
}) {
  if (hasData) {
    return (
      <div className="space-y-3 py-6 text-center text-sm text-muted-foreground">
        <p>{query ? `Không tìm thấy “${query}”.` : "Không có liên hệ phù hợp bộ lọc."}</p>
        <Button size="sm" variant="outline" onClick={onClear}>Xoá bộ lọc</Button>
      </div>
    );
  }
  if (kind === "parent") {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        Chưa có phụ huynh nào liên kết và cho phép giáo viên liên hệ.
      </p>
    );
  }
  return (
    <div className="space-y-2 py-6 text-center text-sm text-muted-foreground">
      <p>Bạn chưa có học viên nào trong khoá hoặc lớp đang dạy.</p>
      <Link href="/teacher/classes" className="text-primary hover:underline">Quản lý lớp</Link>
    </div>
  );
}
