"use client";

import { useCallback, useEffect, useRef } from "react";
import type { AttentionBin, AttentionState } from "@/lib/attention-bins";
import { PULSE_HEARTBEAT_MS, type PulsePayload } from "@/lib/class-pulse";

export type PulseSender = (payload: PulsePayload, reliable: boolean) => unknown;

export interface ClassPulsePublisherOptions {
  /** Học sinh còn bật chia sẻ nhịp lớp; false thì KHÔNG gửi gì ngoài một gói báo đã tắt. */
  sharing: boolean;
  publish?: PulseSender;
  state: AttentionState;
  focusScore: number;
  cameraOn: boolean;
  intervalMs?: number;
  /** Ghi đè cách nhận biết đang rời tab (dùng khi kiểm thử). */
  isTabHidden?: () => boolean;
}

const FIRST_SEND_RETRIES = 3;
const FIRST_SEND_RETRY_MS = 2000;

export function isTabAway(): boolean {
  return document.visibilityState === "hidden" || (typeof document.hasFocus === "function" && !document.hasFocus());
}

/**
 * Phía học sinh: gửi trạng thái chú ý hiện tại cho giáo viên mỗi `intervalMs` (không tin cậy, mất gói không sao) và một gói
 * tin cậy mỗi khi đóng bin 30 giây. Chỉ gửi số liệu tổng hợp; không có khung hình hay landmark. Tắt chia sẻ thì dừng
 * hẳn bộ hẹn và chỉ gửi đúng một gói `off` để giáo viên biết đó là lựa chọn của học sinh, không phải mất kết nối.
 */
export function useClassPulsePublisher(options: ClassPulsePublisherOptions) {
  const latest = useRef(options);
  latest.current = options;
  const { sharing, intervalMs = PULSE_HEARTBEAT_MS } = options;
  const wasSharing = useRef(false);

  const send = useCallback(async (kind: "heartbeat" | "bin", override?: Partial<PulsePayload>, reliable = false): Promise<unknown> => {
    const o = latest.current;
    if (!o.sharing || !o.publish) return undefined;
    const payload = {
      kind,
      state: o.state,
      focus_score: o.focusScore,
      tab_hidden: (o.isTabHidden ?? isTabAway)(),
      camera_on: o.cameraOn,
      ts: Date.now(),
      ...override,
    } as PulsePayload;
    return o.publish(payload, reliable);
  }, []);

  useEffect(() => {
    if (!sharing) {
      if (wasSharing.current) void latest.current.publish?.({ kind: "off", ts: Date.now() }, true);
      wasSharing.current = false;
      return;
    }
    wasSharing.current = true;
    // Phòng LiveKit có thể chưa kết nối khi vừa vào: gói đầu bị từ chối thì thử lại vài lần ngắn để giáo viên thấy sớm.
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const first = (attempt: number) => {
      void send("heartbeat").then((ok) => {
        if (ok === false && attempt < FIRST_SEND_RETRIES && !cancelled) retry = setTimeout(() => first(attempt + 1), FIRST_SEND_RETRY_MS);
      });
    };
    first(0);
    const timer = setInterval(() => void send("heartbeat"), intervalMs);
    return () => {
      cancelled = true;
      clearTimeout(retry);
      clearInterval(timer);
    };
  }, [sharing, intervalMs, send]);

  /**
   * Gắn vào `onBinClosed` của bộ ghi bin: gửi một gói tin cậy lúc đóng bin. Điểm gửi đi là điểm cửa sổ trượt đang hiển
   * (`focusScore`), KHÔNG phải điểm riêng của bin vừa đóng: điểm bin chỉ dùng để lưu, gửi nó cùng trạng thái hiện tại sẽ
   * lại ra cảnh "Mất tập trung" đi kèm điểm cao.
   */
  const onBinClosed = useCallback(
    (bin: AttentionBin) => {
      void send("bin", { state: bin.state, camera_on: bin.camera_mode === "on" }, true);
    },
    [send]
  );

  return { onBinClosed };
}
