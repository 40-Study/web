"use client";

import { ChevronRight, Loader2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { TeacherContactDTO, TeacherContactKind } from "@/services/teacher-contacts.service";
import { BLOCKED_TOOLTIP } from "@/lib/teacher-messaging-copy";
import { contactSubtitle } from "./teacher-contact-groups";
import { Button } from "@/components/ui/button";

/** Dấu hiệu trên một dòng danh bạ: đã có hội thoại (mở lại hội thoại cũ) hoặc bị chặn (vô hiệu). */
export interface ContactRowState {
  existingConversationId?: string;
  blocked: boolean;
  /** Danh sách hội thoại chưa về: chưa biết đã có hội thoại hay chưa. */
  checking?: boolean;
}

export function TeacherContactRow({
  contact,
  view,
  state,
  isPending,
  isDisabled,
  isFailed,
  onSelect,
}: {
  contact: TeacherContactDTO;
  /** Tab đang xem (dòng gộp học viên + phụ huynh hiện theo tab). */
  view: TeacherContactKind;
  state: ContactRowState;
  isPending: boolean;
  /** Đang tạo hội thoại cho dòng khác. */
  isDisabled: boolean;
  /** Vừa bị từ chối: rung nhẹ. */
  isFailed: boolean;
  onSelect: () => void;
}) {
  const hasExisting = !!state.existingConversationId;
  return (
    <li title={state.blocked ? BLOCKED_TOOLTIP : undefined}>
      <Button
        type="button"
        variant="ghost"
        data-contact-row
        aria-busy={state.checking && !hasExisting ? true : undefined}
        aria-label={`Nhắn tin cho ${contact.name}`}
        disabled={state.blocked || isDisabled || isPending}
        onClick={onSelect}
        className={cn(
          "h-auto w-full justify-start gap-3 whitespace-normal px-2.5 py-2 text-left font-normal",
          "hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-primary",
          isPending && "bg-primary/10",
          isFailed && "animate-shake [animation-duration:150ms]",
          (state.blocked || (isDisabled && !isPending)) && "opacity-45"
        )}
      >
        <Avatar
          src={contact.avatar ?? undefined}
          fallback={contact.name}
          size="sm"
          status={contact.is_online ? "online" : undefined}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{contact.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{contactSubtitle(contact, view)}</span>
        </span>
        {isPending ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
        ) : state.blocked ? (
          <Badge className="shrink-0 rounded-full border border-amber-700 px-2 py-0.5 text-[11px] text-amber-700 dark:border-amber-400 dark:text-amber-400">
            Đã chặn
          </Badge>
        ) : hasExisting ? (
          <>
            <Badge className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
              Đã có hội thoại
            </Badge>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </>
        ) : state.checking ? (
          <span className="h-4 w-16 shrink-0 animate-pulse rounded-full bg-muted" aria-hidden="true" data-testid="existing-badge-skeleton" />
        ) : null}
      </Button>
    </li>
  );
}
