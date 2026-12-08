"use client";

import { Camera, CameraOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AttentionCameraStatus } from "@/hooks/use-attention-camera";

/** Opt-in card for the attention camera. Everything keeps working with the camera off. */
export function AttentionCameraConsent({
  enabled,
  status,
  error,
  dismissed,
  onEnable,
  onDisable,
  onDismiss,
}: {
  enabled: boolean;
  status: AttentionCameraStatus;
  error: string;
  dismissed: boolean;
  onEnable: () => void;
  onDisable: () => void;
  onDismiss: () => void;
}) {
  // Thẻ nằm trên nền video tối nên nút outline dùng viền/chữ sáng, không theo theme.
  const button =
    "h-auto min-h-9 gap-2 border-white/20 bg-transparent px-3 py-1.5 text-xs text-white shadow-none hover:bg-white/10 hover:text-white";
  if (enabled) {
    return (
      <div className="max-h-[40dvh] w-72 max-w-full space-y-2 overflow-y-auto rounded-xl border border-white/15 bg-neutral-900/95 p-3 text-xs text-white shadow-xl">
        <p role="status" className="leading-relaxed">
          {status === "running"
            ? "Camera đang giúp ước lượng sự chú ý ngay trên máy bạn."
            : status === "error"
              ? error
              : status === "starting"
                ? "Đang bật camera và tải mô hình theo dõi. Hãy cho phép camera nếu trình duyệt hỏi."
                : "Đang hiệu chuẩn 3 giây: hãy nhìn thẳng vào giữa khung video."}
        </p>
        <Button type="button" variant="outline" onClick={onDisable} className={button}>
          <CameraOff size={14} />
          Tắt camera
        </Button>
      </div>
    );
  }
  if (dismissed)
    return (
      <Button type="button" variant="outline" onClick={onEnable} className={`${button} bg-neutral-900/90`}>
        <Camera size={14} />
        Bật theo dõi chú ý
      </Button>
    );
  return (
    <section
      aria-label="Theo dõi sự chú ý bằng camera"
      className="max-h-[40dvh] w-72 max-w-full space-y-2 overflow-y-auto rounded-xl border border-white/15 bg-neutral-900/95 p-3 text-xs text-white shadow-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <strong className="text-sm">Theo dõi sự chú ý bằng camera (tuỳ chọn)</strong>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label="Đóng"
          className="size-auto rounded p-1 text-white hover:bg-white/10 hover:text-white"
        >
          <X size={14} />
        </Button>
      </div>
      <p className="leading-relaxed text-white/80">
        Camera chỉ chạy ngay trên trình duyệt của bạn để ước lượng hướng nhìn. Không có hình ảnh
        hay video nào được gửi đi hoặc lưu lại; chỉ các chỉ số tổng hợp mỗi 30 giây được ghi nhận.
        Bạn có thể tắt bất cứ lúc nào và vẫn học bình thường khi không bật camera.
      </p>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" onClick={onEnable} className="h-auto min-h-9 gap-2 px-3 py-1.5 text-xs">
          <Camera size={14} />
          Bật camera
        </Button>
        <Button type="button" variant="outline" onClick={onDismiss} className={button}>
          Không, cảm ơn
        </Button>
      </div>
    </section>
  );
}
