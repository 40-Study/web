import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ApiError } from "@/lib/errors";
import type { AiChatAction } from "@/services/ai.service";
import type { ChatActionStatus } from "../chat-storage";

export const FALLBACK_LABELS: Record<AiChatAction["kind"], string> = {
  message_teacher: "Nhắn cho giáo viên",
  message_child: "Nhắn cho con",
  open_course: "Mở khoá học",
  open_lesson: "Mở bài học",
  message_student: "Nhắn cho học sinh",
  approve_absence_request: "Duyệt đơn xin nghỉ",
  reject_absence_request: "Từ chối đơn xin nghỉ",
  open_class: "Mở lớp học",
  open_grading: "Mở trang chấm bài",
  open_absence_requests: "Mở đơn xin nghỉ",
  message_parent: "Nhắn cho phụ huynh",
  create_class_session: "Thêm buổi học",
  reschedule_class_session: "Đổi giờ buổi học",
  cancel_class_session: "Huỷ buổi học",
  extend_assignment_deadline: "Gia hạn bài tập",
  create_leave_request: "Xin nghỉ dạy",
  start_class_now: "Dạy ngay",
  create_personal_event: "Thêm vào lịch cá nhân",
  add_evaluation_note: "Ghi chú vào đánh giá buổi học",
  open_tuition: "Mở trang học phí",
  create_live_assignment: "Giao bài tập",
};

export interface ActionCardProps {
  action: AiChatAction;
  status: ChatActionStatus;
  /** Ghi trạng thái xuống bộ nhớ ngay. Với "sending": false = thẻ đã được xử lý ở nơi khác, không được làm nữa. */
  onStatus: (status: ChatActionStatus) => boolean | void;
}

/** Kết cục của một lần xác nhận, để "Gửi tất cả" đếm. */
export type ConfirmResult = "done" | "failed" | "skipped";

/** Máy chủ đã trả lời dứt khoát là từ chối (4xx): chắc chắn chưa thay đổi gì. Mọi lỗi khác (mất mạng, hết giờ, 5xx) là chưa rõ. */
export const isDefiniteFailure = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408;

export const CARD = "rounded-2xl border border-border bg-card p-3 shadow-xs";
export const LINK =
  "mt-1 inline-flex items-center gap-1 rounded-md text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** Dòng kết quả của thẻ đã xong / chưa rõ / đã huỷ, kèm liên kết kiểm tra. */
export function CardNote({
  icon,
  children,
  href,
  linkText,
}: {
  icon?: ReactNode;
  children: ReactNode;
  href?: string;
  linkText?: string;
}) {
  return (
    <li className={CARD}>
      <p className="flex items-center gap-1.5 text-sm text-foreground">
        {icon}
        {children}
      </p>
      {href && linkText && (
        <Link href={href} className={LINK}>
          {linkText}
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      )}
    </li>
  );
}
