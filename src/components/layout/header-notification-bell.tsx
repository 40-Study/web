"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell } from "lucide-react";
import { getNotificationHref } from "@/lib/notification-route";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StaleDataNotice } from "@/components/common/stale-data-notice";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useUnreadCount,
} from "@/hooks/queries/use-notifications";

/** Format a UTC timestamp into Vietnamese relative time */
function timeAgo(dateStr: string): string {
  const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (diff < 60) return "Vừa xong";
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
  return `${Math.floor(diff / 86400)} ngày trước`;
}

/**
 * Chuông thông báo của thanh trên cùng: số chưa đọc và khung danh sách. Dùng chung cho Header và thanh trên của AI Studio.
 * Có thể điều khiển từ ngoài (`open` + `onOpenChange`) để Header đóng các khung khác khi chuông mở; không truyền thì tự quản.
 * Chỉ vẽ cho người đã đăng nhập (khách không có hộp thư).
 */
export function HeaderNotificationBell({
  open: controlledOpen,
  onOpenChange,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const router = useRouter();
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (next: boolean) => {
    setInnerOpen(next);
    onOpenChange?.(next);
  };
  const { isAuthenticated, user, activeRole } = useAuthStore();
  const normalizedRole = normalizeRole(activeRole);
  const { data: unreadData } = useUnreadCount();
  const {
    data: notifData,
    isLoading: notifLoading,
    isError: notifError,
    refetch: refetchNotifications,
  } = useNotifications(1, open);
  const markReadMutation = useMarkNotificationRead();
  const markAllReadMutation = useMarkAllNotificationsRead();
  const unreadCount = isAuthenticated ? (unreadData?.unread_count ?? 0) : 0;
  const notifications = isAuthenticated ? (notifData?.notifications ?? []) : [];
  if (!isAuthenticated) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-full text-muted-foreground hover:bg-muted"
          aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : "Thông báo"}
        >
          <Bell className="w-5 h-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <Badge className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center bg-primary px-0.5 py-0 text-[10px] font-bold leading-none text-primary-foreground">
              {unreadCount > 99 ? "99+" : unreadCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={8}
        aria-label="Danh sách thông báo"
        className="w-96 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl p-0"
      >
        <div>
          <div className="px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-foreground" />
              <p className="font-medium text-foreground">Thông báo</p>
              {unreadCount > 0 && (
                <Badge className="px-2 py-0.5 bg-muted text-foreground text-xs font-medium rounded-full">
                  {unreadCount} mới
                </Badge>
              )}
            </div>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-xs font-medium text-foreground hover:text-muted-foreground"
                onClick={() => markAllReadMutation.mutate()}
                disabled={markAllReadMutation.isPending}
              >
                Đọc tất cả
              </Button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {/* Q11 #149 M2: còn thông báo cache mà refetch lỗi thì báo rõ, không để danh sách cũ trông như mới. */}
            {notifications.length > 0 && notifError && (
              <StaleDataNotice
                resourceLabel="thông báo"
                className="mx-3 mt-3 mb-0"
                onRetry={() => refetchNotifications()}
              />
            )}
            {notifications.length === 0 && notifLoading ? (
              // Q6-PG-06: chờ danh sách thì hiện khung chờ, không nói "Không có thông báo nào" trong khi vẫn báo "N mới".
              <div role="status" aria-label="Đang tải thông báo" className="animate-pulse space-y-4 px-5 py-4">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="space-y-2">
                    <div className="h-3 w-2/3 rounded bg-muted" />
                    <div className="h-3 w-full rounded bg-muted" />
                  </div>
                ))}
              </div>
            ) : notifications.length === 0 && notifError ? (
              <div role="alert" className="py-10 text-center">
                <p className="text-sm text-muted-foreground">Không tải được thông báo</p>
                <Button
                  type="button"
                  variant="link"
                  className="mt-2 h-auto p-0 text-sm"
                  onClick={() => void refetchNotifications()}
                >
                  Thử lại
                </Button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-12 text-center">
                <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-muted flex items-center justify-center">
                  <Bell className="w-8 h-8 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">Không có thông báo nào</p>
              </div>
            ) : (
              notifications.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  className={`h-auto w-full justify-start whitespace-normal rounded-none border-b border-border px-5 py-4 text-left font-normal last:border-0 active:scale-100 ${!item.is_read ? "bg-primary-50/50 dark:bg-primary-900/20" : ""}`}
                  onClick={() => {
                    if (!item.is_read) markReadMutation.mutate(item.id);
                    setOpen(false);
                    const href = getNotificationHref(item, normalizedRole, user?.id);
                    if (href) router.push(href);
                  }}
                >
                  <div className="flex w-full items-start gap-3">
                    <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${!item.is_read ? "bg-primary-500" : "bg-transparent"}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm leading-snug ${!item.is_read ? "text-foreground font-medium" : "text-foreground"}`}>
                        {item.title}
                      </p>
                      {item.content && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.content}</p>
                      )}
                      <p className="text-xs text-muted-foreground mt-1.5">{timeAgo(item.created_at)}</p>
                    </div>
                  </div>
                </Button>
              ))
            )}
          </div>
          {notifications.length > 0 && (
            <div className="px-5 py-3 border-t border-border bg-muted">
              <Link
                href="/notifications"
                className="text-sm text-primary-600 hover:text-primary-700 font-medium dark:text-primary-400 dark:hover:text-primary-300"
                onClick={() => setOpen(false)}
              >
                Xem tất cả thông báo
              </Link>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
