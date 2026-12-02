"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ClipboardCheck, Loader2, MoreHorizontal, PlayCircle, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Nút ở đầu trang lớp: MỘT nút chính theo trạng thái (nháp: Kích hoạt lớp · đang hoạt động: Điểm danh · lưu trữ:
 * Mở lại lớp), nút phụ "Ghi danh học viên" và menu "⋯" chứa thao tác hiếm "Lưu trữ lớp" (có hộp xác nhận ở panel).
 * Quyền do backend quyết: nút ghi chỉ hiện khi `canManage`/`canWrite` (chưa lưu trữ) đúng.
 */
export function ClassHeaderActions({
  status,
  archived,
  canManage,
  canWrite,
  attendanceHref,
  hasTodaySession,
  activating,
  reopening,
  onActivate,
  onReopen,
  onEnroll,
  onArchive,
}: {
  status?: string;
  archived: boolean;
  canManage: boolean;
  canWrite: boolean;
  /** Chỉ trang giảng viên truyền: khu tổ chức không có điểm danh. */
  attendanceHref?: string;
  hasTodaySession: boolean;
  activating: boolean;
  reopening: boolean;
  onActivate: () => void;
  onReopen: () => void;
  onEnroll: () => void;
  onArchive: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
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

  return (
    <>
      {canWrite && (
        <Button variant={primary ? "outline" : "default"} onClick={onEnroll}>
          <UserPlus className="mr-1 h-4 w-4" aria-hidden="true" />
          Ghi danh học viên
        </Button>
      )}
      {/* Chủ/quản trị tổ chức chỉ được lưu trữ lớp, không xoá (xoá vĩnh viễn là việc của quản trị viên hệ thống). */}
      {canWrite && (
        <Popover open={menuOpen} onOpenChange={setMenuOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Thao tác khác" aria-haspopup="menu">
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-48 p-1" role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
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
