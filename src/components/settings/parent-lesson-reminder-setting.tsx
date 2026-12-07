"use client";

import { CalendarClock } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useReminderSettings, useUpdateReminderSettings } from "@/hooks/queries/use-sessions";

/** Loại nhắc theo reminder_settings của backend áp cho buổi học của lớp (cả nhắc trước giờ lẫn "Đến giờ vào học"). */
const CLASS_EVENT_TYPE = "class";
const DEFAULT_MINUTES = [15];
const DEFAULT_CHANNELS = ["in_app"];

/**
 * Phụ huynh bật/tắt thông báo nhắc lịch học của con (GET/PUT /reminders/settings, loại "class"). Tắt thì backend KHÔNG tạo
 * thông báo nhắc nữa (không chỉ ẩn push), nên hộp thông báo không còn đầy nhắc học. Giữ nguyên các mốc phút đã lưu.
 */
export function ParentLessonReminderSetting() {
  const { data: settings, isLoading } = useReminderSettings();
  const { mutate: updateReminder, isPending } = useUpdateReminderSettings();
  const current = settings?.find((s) => s.event_type === CLASS_EVENT_TYPE);

  const handleToggle = (enabled: boolean) => {
    updateReminder({
      event_type: CLASS_EVENT_TYPE,
      remind_before_minutes: current?.remind_before_minutes?.length ? current.remind_before_minutes : DEFAULT_MINUTES,
      channels: current?.channels?.length ? current.channels : DEFAULT_CHANNELS,
      is_enabled: enabled,
    });
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-4 shadow-sm flex items-center gap-4">
      <div className="p-2.5 bg-primary-50 rounded-xl shrink-0 dark:bg-primary-500/10">
        <CalendarClock className="h-4 w-4 text-primary-500" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-foreground text-sm">Nhắc lịch học của con</p>
        <p className="text-xs text-muted-foreground">
          Nhắc trước giờ học và khi buổi học bắt đầu. Tắt nếu bạn không muốn nhận nhắc cho mỗi buổi.
        </p>
      </div>
      <div className="w-16 flex justify-center shrink-0">
        {isLoading ? (
          <Skeleton className="h-6 w-11 rounded-full" aria-label="Đang tải" />
        ) : (
          <Switch
            checked={current?.is_enabled ?? true}
            disabled={isPending}
            onCheckedChange={handleToggle}
            aria-label="Nhắc lịch học của con"
          />
        )}
      </div>
    </div>
  );
}
