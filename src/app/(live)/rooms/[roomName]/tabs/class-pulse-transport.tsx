"use client";

import { useRoomContext } from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import { useEffect, useRef } from "react";
import { CLASS_PULSE_TOPIC } from "@/lib/class-pulse";

export interface PulseSendOptions {
  reliable: boolean;
  destinationIdentities: string[];
}

/** Hàm gửi gói nhịp lớp; trả false khi không gửi được (mất kết nối, thiếu quyền, không có người nhận). */
export type PulsePublisher = (payload: Uint8Array, options: PulseSendOptions) => Promise<boolean>;

export interface PulseDataSender {
  publishData: (
    payload: Uint8Array,
    options: { reliable: boolean; topic: string; destinationIdentities: string[] }
  ) => Promise<unknown>;
}

/**
 * Gửi một gói lên topic `class_pulse`, CHỈ tới `destinationIdentities`. Danh sách rỗng bị từ chối thẳng: LiveKit coi rỗng là
 * "gửi cho mọi người" nên trạng thái chú ý sẽ lọt tới học sinh khác. Lỗi chỉ log nhẹ, không báo người dùng: nhịp lớp
 * gửi liên tục, mất một gói không sao (khác giơ tay/chat).
 */
export async function publishPulsePacket(
  participant: PulseDataSender,
  payload: Uint8Array,
  { reliable, destinationIdentities }: PulseSendOptions
): Promise<boolean> {
  if (destinationIdentities.length === 0) return false;
  try {
    await participant.publishData(payload, { reliable, topic: CLASS_PULSE_TOPIC, destinationIdentities });
    return true;
  } catch (error) {
    console.debug("[ClassPulse] Không gửi được nhịp lớp:", error);
    return false;
  }
}

/**
 * Cầu nối LiveKit cho "Nhịp lớp" (đặt trong LiveKitRoom): chuyển gói topic `class_pulse` nhận được lên RoomClient kèm
 * danh tính người gửi thật, và trao cho RoomClient hàm gửi gói của phòng này.
 */
export function ClassPulseTransport({
  onPacket,
  onPublisherReady,
}: {
  onPacket?: (payload: Uint8Array, senderIdentity: string | undefined) => void;
  onPublisherReady?: (publisher: PulsePublisher | null) => void;
}) {
  const room = useRoomContext();
  const onPacketRef = useRef(onPacket);
  onPacketRef.current = onPacket;
  const onReadyRef = useRef(onPublisherReady);
  onReadyRef.current = onPublisherReady;

  useEffect(() => {
    if (!room) return;
    const handle = (payload: Uint8Array, participant?: { identity: string }, _kind?: unknown, topic?: string) => {
      if (topic === CLASS_PULSE_TOPIC) onPacketRef.current?.(payload, participant?.identity);
    };
    room.on(RoomEvent.DataReceived, handle);
    return () => {
      room.off(RoomEvent.DataReceived, handle);
    };
  }, [room]);

  useEffect(() => {
    if (!room) return;
    onReadyRef.current?.((payload, options) =>
      room.state === ConnectionState.Connected ? publishPulsePacket(room.localParticipant, payload, options) : Promise.resolve(false)
    );
    return () => onReadyRef.current?.(null);
  }, [room]);

  return null;
}
