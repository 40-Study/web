"use client";

import { useDevices } from "@/hooks/queries/use-auth";
import { LogoutAllButton } from "@/components/settings/logout-all-button";
import { describeDevice } from "@/lib/device-label";
import { formatVnDateTime } from "@/lib/vn-datetime";
import { Badge } from "@/components/ui/badge";

export default function DevicesPage() {
  const { data, isLoading } = useDevices();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-bold text-foreground">Thiết bị đăng nhập</h1>
        <div className="animate-pulse space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-muted-foreground/20" />
          ))}
        </div>
      </div>
    );
  }

  const devices = data?.devices || [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Thiết bị đăng nhập</h1>
        {devices.length > 1 && (
          <LogoutAllButton />
        )}
      </div>

      <div className="space-y-4">
        {devices.map((device) => {
          const { label, sessionLabel } = describeDevice(device);
          return (
            <div
              key={device.device_id}
              className="flex items-center justify-between rounded-xl bg-card p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground">{label}</span>
                  {device.is_current && (
                    <Badge className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-500/15 dark:text-green-300">
                      Thiết bị này
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {sessionLabel && `${sessionLabel} • `}Đăng nhập lúc{" "}
                  {formatVnDateTime(device.logged_in_at)}
                </p>
              </div>
            </div>
          );
        })}

        {devices.length === 0 && (
          <div className="rounded-xl bg-card p-8 text-center shadow-sm">
            <p className="text-muted-foreground">Không có thiết bị nào</p>
          </div>
        )}
      </div>
    </div>
  );
}
