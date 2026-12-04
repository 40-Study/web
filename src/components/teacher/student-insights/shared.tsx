"use client";

import { useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { useStartDirectChat } from "@/hooks/use-start-direct-chat";
import { LEVEL_DOT_CLASS, LEVEL_LABEL, LEVEL_TEXT_CLASS } from "@/lib/student-insight";
import { PARENT_FORBIDDEN_MESSAGE, TEACHER_FORBIDDEN_MESSAGE } from "@/lib/teacher-messaging-copy";
import { cn } from "@/lib/utils";
import type { AlertLevel, InsightParent } from "@/services/student-insight.service";

/** Giá trị "tất cả" của Select (Radix không nhận value rỗng). */
export const ALL = "all";

/** Chấm màu nhỏ + chữ mức cảnh báo (không tô nền). */
export function LevelIndicator({ level, className }: { level: AlertLevel; className?: string }) {
  if (level === "none") return <span className={cn("text-muted-foreground", className)}>—</span>;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm", LEVEL_TEXT_CLASS[level], className)}>
      <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", LEVEL_DOT_CLASS[level])} aria-hidden="true" />
      {LEVEL_LABEL[level]}
    </span>
  );
}

/** Lớp giảng viên phụ trách (bỏ dòng chỉ dạy thay: không thuộc phạm vi quản lý học viên). */
export function useManagedClasses() {
  const query = useMyClasses();
  const classes = (query.data ?? []).filter((c) => c.teacher_role !== "substitute");
  return { ...query, classes };
}

export function ClassFilterSelect({
  value,
  onChange,
  label = "Lớp",
  allLabel = "Tất cả lớp",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  allLabel?: string;
  className?: string;
}) {
  const { classes } = useManagedClasses();
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={cn("w-full sm:w-[200px]", className)} aria-label={label}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {classes.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const INVITE_PARENT_DRAFT =
  "Chào em, thầy/cô chưa thấy tài khoản phụ huynh nào liên kết với em. Em vào Cài đặt > Gia đình để mời phụ huynh liên kết giúp thầy/cô nhé, để thầy/cô tiện trao đổi về việc học của em.";

/**
 * Nhắn HS · Nhắn PH · Mời PH liên kết cho một học viên. Hội thoại qua POST /conversations/direct (quy tắc ai nhắn được ai do
 * backend quyết định, lỗi báo bằng toast). Giảng viên không có API mời phụ huynh: "Mời PH liên kết" mở hội thoại với học viên
 * kèm lời nhắn soạn sẵn hướng dẫn tự mời trong Cài đặt > Gia đình (luồng con mời phụ huynh có sẵn).
 */
export function StudentContactActions({
  student,
  parents,
  size = "xs",
}: {
  student: { id: string; name: string };
  parents: InsightParent[];
  size?: "xs" | "sm";
}) {
  const studentChat = useStartDirectChat({ forbiddenMessage: TEACHER_FORBIDDEN_MESSAGE });
  const parentChat = useStartDirectChat({ forbiddenMessage: PARENT_FORBIDDEN_MESSAGE });
  const busy = studentChat.isBusy || parentChat.isBusy;
  const btn = size === "xs" ? "h-8 px-3 text-[13px]" : undefined;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={btn}
        disabled={busy}
        aria-label={`Nhắn tin cho ${student.name}`}
        onClick={() => studentChat.start(student.id)}
      >
        {studentChat.isPending && studentChat.pendingUserId === student.id && (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        Nhắn HS
      </Button>
      {parents.length === 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={btn}
          disabled={busy}
          title="Chưa có phụ huynh liên kết. Mở tin nhắn soạn sẵn nhờ học viên mời phụ huynh."
          aria-label={`Nhờ ${student.name} mời phụ huynh liên kết`}
          onClick={() => studentChat.start(student.id, INVITE_PARENT_DRAFT)}
        >
          Mời PH liên kết
        </Button>
      ) : parents.length === 1 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={btn}
          disabled={busy}
          aria-label={`Nhắn phụ huynh ${parents[0].name} của ${student.name}`}
          onClick={() => parentChat.start(parents[0].id)}
        >
          Nhắn PH
        </Button>
      ) : (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={btn}
              disabled={busy}
              aria-label={`Chọn phụ huynh của ${student.name} để nhắn`}
            >
              Nhắn PH
              <ChevronDown className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-60 space-y-1 p-2">
            {parents.map((p) => (
              <Button
                key={p.id}
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                disabled={busy}
                onClick={() => parentChat.start(p.id)}
              >
                {p.name}
              </Button>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

/** Hộp xác nhận gỡ cảnh báo, ghi chú không bắt buộc (≤ 500 ký tự như backend). */
export function DismissAlertsDialog({
  open,
  onOpenChange,
  studentName,
  className,
  count,
  isPending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentName: string;
  className: string;
  /** Số cảnh báo đang mở của học viên trong lớp (student_open_alerts), kể cả tín hiệu bị bộ lọc ẩn. */
  count: number;
  isPending: boolean;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setNote("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Gỡ cảnh báo cho {studentName}, lớp {className}?
          </DialogTitle>
          <DialogDescription>
            Mọi tín hiệu đang mở của học viên ở lớp {className}
            {count > 0 ? ` (${count} tín hiệu, kể cả tín hiệu đang bị bộ lọc ẩn)` : ""} sẽ được gỡ. Cảnh báo tự bật lại
            nếu có tín hiệu mới.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="dismiss-note">Ghi chú (không bắt buộc)</Label>
          <Textarea
            id="dismiss-note"
            value={note}
            maxLength={500}
            rows={3}
            placeholder="Ví dụ: Đã gọi phụ huynh, em ốm."
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Huỷ
          </Button>
          <Button type="button" onClick={() => onConfirm(note)} isLoading={isPending} disabled={isPending}>
            Gỡ cảnh báo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
