"use client";

import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { effectiveEndTime } from "@/lib/assignment-status";
import { submissionLabel } from "@/lib/assignment-submission";
import { assignmentKindLabel, type ClassifiedAssignment, type StudentAssignment } from "@/lib/student-assignment-grouping";
import { formatVnDateTime } from "@/lib/vn-datetime";

const formatDeadline = (iso?: string): string => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? formatVnDateTime(d) : "";
};

/**
 * Một dòng bài tập: tên bài, TÊN LỚP · loại bài, hạn và một nút theo trạng thái.
 * "Làm bài" (chính) khi còn nhận bài và chưa nộp; "Xem bài nộp" (phụ) khi đã nộp và bài còn mở; bài đã nộp nhưng đã
 * đóng dẫn tới "Xem điểm" khi điểm đã được chốt (không mở lại màn làm bài vì web không chặn nộp theo hạn); chưa chốt thì
 * nút "Chờ chốt điểm" bị khoá (điểm tự chấm chỉ vào "Điểm của tôi" sau khi giảng viên chốt); chưa mở / đã đóng thì nút bị khoá.
 * Tên lớp lấy từ `class_name` của API; không có thì ẩn, tuyệt đối không hiện id lớp.
 */
export function StudentAssignmentRow({
  entry,
  onOpen,
}: {
  entry: ClassifiedAssignment;
  onOpen: (item: StudentAssignment) => void;
}) {
  const { item, status, pastDue, submitted } = entry;
  const label = submissionLabel(item.my_submission);
  const deadline = formatDeadline(effectiveEndTime(item));
  const extended = Boolean(item.has_extension);
  const className = item.class_name?.trim();
  const overdueUnsent = pastDue && !submitted;
  const gradePending = submitted && typeof item.my_submission?.score !== "number";

  let action: React.ReactNode;
  if (status === "active" && submitted) {
    action = (
      <Button type="button" variant="outline" size="sm" className="max-sm:min-h-11" onClick={() => onOpen(item)}>
        Xem bài nộp
      </Button>
    );
  } else if (status === "active") {
    action = (
      <Button type="button" size="sm" className="max-sm:min-h-11" onClick={() => onOpen(item)}>
        Làm bài
      </Button>
    );
  } else if (submitted && gradePending) {
    action = (
      <Button type="button" variant="outline" size="sm" className="max-sm:min-h-11" disabled>
        Chờ chốt điểm
      </Button>
    );
  } else if (submitted) {
    action = (
      <Button asChild variant="outline" size="sm" className="max-sm:min-h-11">
        <Link href="/my-grades">Xem điểm</Link>
      </Button>
    );
  } else {
    action = (
      <Button type="button" variant="outline" size="sm" className="max-sm:min-h-11" disabled>
        {status === "ended" ? "Đã đóng" : "Chưa mở"}
      </Button>
    );
  }

  return (
    <li
      data-overdue={overdueUnsent || undefined}
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between",
        overdueUnsent && "border-l-4 border-l-orange-400",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-600 dark:bg-primary-950 dark:text-primary-400">
          <ClipboardList className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug">{item.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {className && <span className="font-medium text-foreground/80">{className} · </span>}
            {assignmentKindLabel(item)}
          </p>
          {/* div, không phải p: Badge là div, đặt trong p thì HTML sai và React báo lỗi hydration. */}
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {label && (
              <Badge variant="success" className="shrink-0 whitespace-nowrap">
                {label}
              </Badge>
            )}
            {gradePending && <span className="text-muted-foreground">Điểm hiện ở mục Điểm của tôi sau khi giảng viên chốt</span>}
            {!item.is_published && <span className="text-muted-foreground">Chưa công bố</span>}
            {deadline && (
              <span className={cn(overdueUnsent ? "font-medium text-orange-600 dark:text-orange-400" : "text-muted-foreground")}>
                {overdueUnsent ? "Quá hạn, còn nộp muộn · " : extended ? "Hạn riêng (đã gia hạn): " : "Hạn: "}
                {deadline}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 sm:justify-end [&>*]:max-sm:w-full">{action}</div>
    </li>
  );
}
