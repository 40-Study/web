"use client";

import { useDataChannel } from "@livekit/components-react";
import { LIVE_POLL_TOPIC, parseLivePollPacket, type LivePollPacket } from "@/lib/live-poll";

/** Nhận gói `live_poll` do máy chủ phát (đặt trong LiveKitRoom). Gói do người trong phòng tự gửi bị bỏ. */
export function LivePollReceiver({ onPacket }: { onPacket?: (packet: LivePollPacket) => void }) {
  useDataChannel(LIVE_POLL_TOPIC, (msg) => {
    const packet = parseLivePollPacket(msg.payload, msg.topic, msg.from?.identity);
    if (packet) onPacket?.(packet);
  });
  return null;
}
