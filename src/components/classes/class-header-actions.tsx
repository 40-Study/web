"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ClipboardCheck, Loader2, MoreHorizontal, Pencil, PlayCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Nút ở đầu trang lớp: MỘT nút chính theo trạng thái (nháp: Kích hoạt lớp · đang hoạt động: Điểm danh · lưu trữ:
 * Mở lại lớp), nút phụ "Ghi danh học viên" (ẩn khi lớp đã kết thúc) và menu "⋯" chứa thao tác hiếm "Lưu trữ lớp" (có
 * hộp xác nhận ở panel) cùng "Sửa thông tin lớp". Lớp nháp/lưu trữ vẫn có link "Xem điểm danh" (trang điểm danh có chế độ chỉ xem).
 * Quyền do backend quyết: nút ghi chỉ hiện khi `canManage`/`canWrite` (chưa lưu trữ) đúng.
 */
export function ClassHeaderActions({
  status,
  archived,
  canManage,
  canWrite,
  canEnroll,
  attendanceHref,
  hasTodaySession,
  activating,
  reopening,
  onActivate,
  onReopen,
  onEnroll,
  onArchive,
  onEditInfo,
}: {
  status?: string;
  archived: boolean;
  canManage: boolean;
  canWrite: boolean;
  /** Được ghi danh thêm học viên: `canWrite` và lớp chưa qua ngày kết thúc. */
  canEnroll: boolean;
  /** Chỉ trang giảng viên truyền: khu tổ chức không có điểm danh. */
  attendanceHref?: string;
  hasTodaySession: boolean;
  activating: boolean;
  reopening: boolean;
  onActivate: () => void;
  onReopen: () => void;
  onEnroll: () => void;
  onArchive: () => void;
  /** "Sửa thông tin lớp" (tên, mô tả, sĩ số, ngày) trong menu "⋯" (chỉ có khi `canWrite`); vắng thì không có mục. */
  onEditInfo?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const spinner = (busy: boolean, Icon: typeof PlayCircle) =>
    busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : <Icon className="mr-1 h-4 w-4" aria-hidden="true" />;

  let primary: React.ReactNode = null;
  if (canManage && status === "draft") {
    primary = (
      <Button onClick={onActivate} disabled={activating}>
        {spinner(activating, PlayCircle)}
        Kích hoạt lớp
      </Button>
    );
  } else if (canManage && archived) {
    primary = (
      <Button onClick={onReopen} disabled={reopening}>
        {spinner(reopening, ArchiveRestore)}
        Mở lại lớp
      </Button>
    );
  } else if (attendanceHref && status !== "draft" && !archived) {
    primary = (
      <Button asChild>
        <Link href={attendanceHref}>
          <ClipboardCheck className="mr-1 h-4 w-4" aria-hidden="true" />
          {hasTodaySession ? "Điểm danh buổi hôm nay" : "Điểm danh"}
        </Link>
      </Button>
    );
  }

  // Lớp nháp/lưu trữ không có nút Điểm danh chính nhưng vẫn xem được điểm danh đã có.
  const viewAttendance =
    attendanceHref && (status === "draft" || archived) ? (
      <Button asChild variant="outline">
        <Link href={attendanceHref}>
          <ClipboardCheck className="mr-1 h-4 w-4" aria-hidden="true" />
          Xem điểm danh
        </Link>
      </Button>
    ) : null;

  return (
    <>
      {viewAttendance}
      {canEnroll && (
        <Button variant={primary ? "outline" : "default"} onClick={onEnroll}>
          <UserPlus className="mr-1 h-4 w-4" aria-hidden="true" />
          Ghi danh học viên
        </Button>
      )}
      {/* Chủ/quản trị tổ chức chỉ được lưu trữ lớp, không xoá (xoá vĩnh viễn là việc của quản trị viên hệ thống). */}
      {canWrite && (
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <Button ref={menuButtonRef} variant="outline" size="icon" aria-label="Thao tác khác" aria-haspopup="menu">
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-52 p-1" role="menu">
            {onEditInfo && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  // Như "Lưu trữ lớp": trả focus về nút ⋯ trước khi mở hộp để đóng hộp xong focus quay lại đó.
                  menuButtonRef.current?.focus();
                  setMenuOpen(false);
                  onEditInfo();
                }}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Sửa thông tin lớp
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                // Đưa focus về nút ⋯ trước khi mở hộp xác nhận: mục menu sắp bị gỡ khỏi DOM nên Dialog không có
                // chỗ để trả focus; nhờ vậy đóng hộp xác nhận (Huỷ/Esc/xong) focus quay về nút ⋯.
                menuButtonRef.current?.focus();
                setMenuOpen(false);
                onArchive();
              }}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Archive className="h-4 w-4" aria-hidden="true" />
              Lưu trữ lớp
            </button>
          </PopoverContent>
        </Popover>
      )}
      {primary}
    </>
  );
}
