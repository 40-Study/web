"use client";

import Link from "next/link";
import { useState } from "react";
import { LayoutGrid, MoreHorizontal, Presentation, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HeaderAccountPanel } from "@/components/layout/header-account-panel";
import { HeaderNotificationBell } from "@/components/layout/header-notification-bell";
import { StudioSearchDialog } from "@/components/layout/studio-search-dialog";
import { StartClassNowButton } from "@/components/teacher/start-class-now-button";
import { useNotificationSocket } from "@/hooks/use-notification-socket";

const ROW = "flex w-full items-center gap-3 px-4 py-2.5 text-sm text-foreground transition-colors hover:bg-muted";

/**
 * Hành động bên phải thanh trên của AI Studio, thay cho Header chung: "Dạy ngay", chuông thông báo và menu "…" gom phần
 * còn lại của Header (tìm khoá học, danh mục, khoá học giảng dạy, tài khoản, chuyển vai trò, đăng xuất). Dùng lại các
 * thành phần của Header; chỉ giảng viên vào được trang này nên không cần nhánh theo vai.
 */
export function StudioHeaderActions() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Header chung (nơi mở kết nối thông báo thời gian thực) không có mặt ở Studio.
  useNotificationSocket();
  const close = () => setMenuOpen(false);
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <StartClassNowButton compact size="sm" className="gap-1.5 rounded-full" />
      <HeaderNotificationBell />
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9 rounded-full text-muted-foreground" aria-label="Thêm">
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={8} collisionPadding={8} aria-label="Menu thêm" className="w-72 rounded-2xl p-0 py-2">
          <Button
            type="button"
            variant="ghost"
            className={`${ROW} h-auto justify-start rounded-none font-normal active:scale-100`}
            onClick={() => {
              close();
              setSearchOpen(true);
            }}
          >
            <Search className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <span className="flex-1 text-left">Tìm khoá học</span>
            <kbd className="rounded border bg-muted px-1.5 text-[10px] text-muted-foreground">Ctrl K</kbd>
          </Button>
          <Link href="/courses" className={ROW} onClick={close}>
            <LayoutGrid className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            Danh mục khoá học
          </Link>
          <Link href="/teacher/courses" className={ROW} onClick={close}>
            <Presentation className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            Khoá học giảng dạy
          </Link>
          <div className="mt-2 border-t">
            <HeaderAccountPanel onClose={close} />
          </div>
        </PopoverContent>
      </Popover>
      <StudioSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
