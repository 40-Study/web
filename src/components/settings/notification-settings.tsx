"use client";

import { Bell, Mail, Smartphone } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useNotificationSettings, useUpdateNotificationSettings } from "@/hooks/queries/use-notification-settings";
import { useAuthStore } from "@/stores/auth.store";
import { normalizeRole } from "@/lib/routes";
import { Skeleton } from "@/components/ui/skeleton";
import { ParentLessonReminderSetting } from "./parent-lesson-reminder-setting";

// ─── Field mapping ───────────────────────────────────────────────────────────
// Maps UI items to backend field names for email + push channels

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  emailField: string | null;
  pushField: string | null;
  /** N-05 (QA4 261123): chuỗi học, thành tích, bảng xếp hạng là của người học; phụ huynh không có (như P-05). */
  hideForParent?: boolean;
  /** Chỉ phụ huynh thấy (thông báo về con). */
  parentOnly?: boolean;
}

const ITEMS: NotificationItem[] = [
  {
    id: "streak",
    title: "Nhắc nhở chuỗi học",
    description: "Nhắc hàng ngày để duy trì chuỗi ngày học liên tiếp",
    emailField: "email_recommendations",
    pushField: "push_streak_reminders",
    hideForParent: true,
  },
  {
    id: "achievements",
    title: "Mở khoá thành tích",
    description: "Khi bạn đạt được thành tích mới",
    emailField: null,
    pushField: "push_achievements",
    hideForParent: true,
  },
  {
    id: "course-updates",
    title: "Cập nhật khoá học",
    description: "Nội dung mới trong các khoá học đã đăng ký",
    emailField: "email_course_updates",
    pushField: "push_course_updates",
  },
  {
    id: "leaderboard",
    title: "Thay đổi bảng xếp hạng",
    description: "Thay đổi vị trí trong giải đấu của bạn",
    emailField: null,
    pushField: "push_quiz_reminders",
    hideForParent: true,
  },
  {
    id: "child-focus",
    title: "Cảnh báo con mất tập trung",
    description: "Khi con chuyển tab, rời màn hình nhiều lúc học video",
    emailField: null,
    pushField: "push_child_focus_alerts",
    parentOnly: true,
  },
  {
    id: "marketing",
    title: "Khuyến mãi & Tin tức",
    description: "Ưu đãi đặc biệt và cập nhật nền tảng",
    emailField: "email_promotions",
    pushField: "push_promotions",
  },
];

// ─── Component ───────────────────────────────────────────────────────────────

export function NotificationSettings() {
  const { data: settings, isLoading } = useNotificationSettings();
  const { mutate: updateSetting } = useUpdateNotificationSettings();
  const isParent = normalizeRole(useAuthStore((st) => st.activeRole)) === "PARENT";
  const visibleItems = ITEMS.filter((item) => (isParent ? !item.hideForParent : !item.parentOnly));

  const getValue = (field: string | null): boolean => {
    if (!field || !settings) return false;
    return settings[field] ?? false;
  };

  const handleToggle = (field: string | null, value: boolean) => {
    if (!field) return;
    updateSetting({ [field]: value });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">Thông báo</h2>
        <p className="text-sm text-muted-foreground mt-1">Chọn loại thông báo bạn muốn nhận</p>
      </div>

      {/* Channel headers */}
      <div className="flex items-center gap-4 px-5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        <div className="flex-1" />
        <div className="w-16 text-center flex flex-col items-center gap-1">
          <Mail className="h-4 w-4" />
          <span>Email</span>
        </div>
        <div className="w-16 text-center flex flex-col items-center gap-1">
          <Smartphone className="h-4 w-4" />
          <span>Thông báo đẩy</span>
        </div>
      </div>

      {/* Settings list */}
      <div className="space-y-3">
        {visibleItems.map((item) => (
          <div
            key={item.id}
            className="bg-card rounded-2xl border border-border p-4 shadow-sm flex items-center gap-4"
          >
            <div className="p-2.5 bg-primary-50 rounded-xl shrink-0 dark:bg-primary-500/10">
              <Bell className="h-4 w-4 text-primary-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-foreground text-sm">{item.title}</p>
              <p className="text-xs text-muted-foreground truncate">{item.description}</p>
            </div>

            {/* Email toggle */}
            <div className="w-16 flex justify-center shrink-0">
              {item.emailField && isLoading ? (
                <Skeleton className="h-6 w-11 rounded-full" aria-label="Đang tải" />
              ) : item.emailField ? (
                <Switch
                  checked={getValue(item.emailField)}
                  onCheckedChange={(v) => handleToggle(item.emailField, v)}
                  aria-label={`${item.title} — email`}
                />
              ) : (
                <span className="text-gray-200 text-lg">—</span>
              )}
            </div>

            {/* Push toggle */}
            <div className="w-16 flex justify-center shrink-0">
              {item.pushField && isLoading ? (
                <Skeleton className="h-6 w-11 rounded-full" aria-label="Đang tải" />
              ) : item.pushField ? (
                <Switch
                  checked={getValue(item.pushField)}
                  onCheckedChange={(v) => handleToggle(item.pushField, v)}
                  aria-label={`${item.title} — push`}
                />
              ) : (
                <span className="text-gray-200 text-lg">—</span>
              )}
            </div>
          </div>
        ))}
        {/* Nhắc lịch học của con có cài đặt riêng (reminder_settings), không nằm trong notification_settings. */}
        {isParent && <ParentLessonReminderSetting />}
      </div>

      <p className="text-xs text-muted-foreground px-1">
        Bạn có thể huỷ đăng ký nhận email bất cứ lúc nào bằng cách nhấn vào liên kết huỷ đăng ký trong email.
      </p>
    </div>
  );
}
