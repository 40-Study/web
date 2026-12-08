"use client";

import { useEffect } from "react";
import { useDataChannel, useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { LIVE_POLL_TOPIC, parseLivePollPacket, type LivePollPacket } from "@/lib/live-poll";

interface LivePollReceiverProps {
  onPacket?: (packet: LivePollPacket) => void;
  /** Kết nối LiveKit vừa nối lại: gói data trong lúc mất kết nối đã rơi, cần đọc lại câu hỏi từ REST. */
  onReconnected?: () => void;
}

/** Nhận gói `live_poll` do máy chủ phát (đặt trong LiveKitRoom). Gói do người trong phòng tự gửi bị bỏ. */
export function LivePollReceiver({ onPacket, onReconnected }: LivePollReceiverProps) {
  const room = useRoomContext();
  useDataChannel(LIVE_POLL_TOPIC, (msg) => {
    const packet = parseLivePollPacket(msg.payload, msg.topic, msg.from?.identity);
    if (packet) onPacket?.(packet);
  });
  useEffect(() => {
    if (!onReconnected) return;
    const reload = () => onReconnected();
    room.on(RoomEvent.Reconnected, reload);
    return () => {
      room.off(RoomEvent.Reconnected, reload);
    };
  }, [room, onReconnected]);
  return null;
}
