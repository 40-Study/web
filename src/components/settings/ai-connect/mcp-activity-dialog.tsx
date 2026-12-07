"use client";

import { useState } from "react";
import { Activity, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMcpCalls } from "@/hooks/queries/use-mcp-access";
import { formatVnDateTime } from "@/lib/vn-datetime";

// Tên dễ hiểu của tool cho chủ tài khoản (mã tool vẫn hiện nhỏ bên cạnh).
const TOOL_LABELS: Record<string, string> = {
  list_my_children: "Xem danh sách con",
  get_child_overview: "Xem tổng quan của con",
  get_child_schedule: "Xem lịch học của con",
  get_child_recent_learning: "Xem việc học gần đây của con",
  get_child_grades: "Xem điểm của con",
  get_child_attendance: "Xem chuyên cần của con",
  get_child_assignments: "Xem bài tập của con",
  get_child_tuition: "Xem học phí của con",
  get_my_schedule: "Xem lịch",
  get_my_recent_learning: "Xem việc học gần đây",
  get_my_assignments: "Xem bài tập",
  get_my_grades: "Xem điểm",
  get_my_tuition: "Xem học phí",
  get_lesson_content: "Đọc nội dung bài học",
  search_courses: "Tìm khoá học",
  get_course_overview: "Xem thông tin khoá học",
  get_teacher_profile: "Xem hồ sơ giáo viên",
  get_my_classes: "Xem lớp phụ trách",
  get_class_insights: "Xem tình hình lớp",
  get_class_students: "Xem học sinh của lớp",
  get_teacher_assignments: "Xem bài tập các lớp",
  get_class_sessions: "Xem buổi học của lớp",
  get_absence_requests: "Xem đơn xin nghỉ",
  get_my_contests: "Xem cuộc thi",
  get_teacher_analytics: "Xem số liệu buổi học/bài tập",
  get_my_contacts: "Xem danh bạ lớp",
  get_my_wallet: "Xem ví",
  get_my_course_stats: "Xem số liệu khoá học",
};

const ERROR_LABELS: Record<string, string> = {
  insufficient_scope: "token chưa được cấp quyền",
  permission_denied: "không có quyền",
  not_linked: "chưa liên kết",
  not_found: "không tìm thấy",
  invalid_args: "tham số sai",
  unavailable: "tạm lỗi",
};

/** Nút + hộp thoại xem 50 lần AI đọc dữ liệu gần nhất qua một token hoặc một ứng dụng. */
export function McpActivityDialog({ kind, id, name }: { kind: "token" | "app"; id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError } = useMcpCalls(kind, open ? id : null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)} className="gap-1.5 rounded-lg">
        <Activity className="h-4 w-4" aria-hidden />
        Hoạt động
      </Button>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Hoạt động của “{name}”</DialogTitle>
          <DialogDescription>50 lần AI đọc dữ liệu gần nhất. Hệ thống không lưu nội dung câu hỏi hay dữ liệu trả về.</DialogDescription>
        </DialogHeader>
        {isLoading && <div className="h-24 animate-pulse rounded-xl bg-muted" />}
        {isError && <p className="text-sm text-destructive">Không tải được hoạt động, bạn thử lại sau nhé.</p>}
        {data && data.length === 0 && <p className="text-sm text-muted-foreground">Chưa có hoạt động nào.</p>}
        {data && data.length > 0 && (
          <ul className="divide-y divide-border">
            {data.map((call) => (
              <li key={call.id} className="flex items-start gap-3 py-2.5">
                {call.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Thành công" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="Bị từ chối" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-foreground">
                    {TOOL_LABELS[call.tool] ?? call.tool}
                    {!call.ok && call.error_code && (
                      <span className="text-muted-foreground"> · {ERROR_LABELS[call.error_code] ?? call.error_code}</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatVnDateTime(call.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
