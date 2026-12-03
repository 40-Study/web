"use client";

import { Camera, CameraOff, X } from "lucide-react";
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
  const button =
    "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium hover:bg-white/10";
  if (enabled) {
    return (
      <div className="w-72 space-y-2 rounded-xl border border-white/15 bg-neutral-900/95 p-3 text-xs text-white shadow-xl">
        <p role="status" className="leading-relaxed">
          {status === "running"
            ? "Camera đang giúp ước lượng sự chú ý ngay trên máy bạn."
            : status === "error"
              ? error
              : "Đang hiệu chuẩn 3 giây: hãy nhìn thẳng vào giữa khung video."}
        </p>
        <button onClick={onDisable} className={button}>
          <CameraOff size={14} />
          Tắt camera
        </button>
      </div>
    );
  }
  if (dismissed)
    return (
      <button onClick={onEnable} className={`${button} bg-neutral-900/90 text-white`}>
        <Camera size={14} />
        Bật theo dõi chú ý
      </button>
    );
  return (
    <section
      aria-label="Theo dõi sự chú ý bằng camera"
      className="w-72 space-y-2 rounded-xl border border-white/15 bg-neutral-900/95 p-3 text-xs text-white shadow-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <strong className="text-sm">Theo dõi sự chú ý bằng camera (tuỳ chọn)</strong>
        <button onClick={onDismiss} aria-label="Đóng" className="rounded p-1 hover:bg-white/10">
          <X size={14} />
        </button>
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
        <button onClick={onEnable} className={`${button} bg-primary text-primary-foreground`}>
          <Camera size={14} />
          Bật camera
        </button>
        <button onClick={onDismiss} className={button}>
          Không, cảm ơn
        </button>
      </div>
    </section>
  );
}
