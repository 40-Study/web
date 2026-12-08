"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  encodePulse,
  parsePulse,
  pulseDestinations,
  type PulsePayload,
} from "@/lib/class-pulse";
import { createPulseStore } from "@/lib/class-pulse-store";
import type { PulsePublisher } from "./tabs/class-pulse-transport";

interface Participant {
  identity: string;
  name: string;
  isManager?: boolean;
}

export interface UseClassPulseOptions {
  /** Người điều hành (host, trợ giảng) nhận và xem nhịp lớp; học sinh chỉ gửi. */
  isManager: boolean;
  hostId: string | null;
  selfIdentity: string | null;
  participants: readonly Participant[];
}

/**
 * "Nhịp lớp" của phòng: giữ kho trạng thái chú ý theo học sinh (cho người điều hành) và hàm gửi nhịp của chính mình
 * (cho học sinh). Kho nằm ngoài React nên gói mới không làm RoomClient render lại.
 */
export function useClassPulse(options: UseClassPulseOptions) {
  const store = useMemo(() => createPulseStore(), []);
  const opts = useRef(options);
  opts.current = options;
  const publisherRef = useRef<PulsePublisher | null>(null);

  const setPublisher = useCallback((publisher: PulsePublisher | null) => {
    publisherRef.current = publisher;
  }, []);

  const handlePacket = useCallback(
    (payload: Uint8Array, senderIdentity: string | undefined) => {
      const { isManager, participants, selfIdentity } = opts.current;
      if (!isManager || !senderIdentity || senderIdentity === selfIdentity) return;
      // Người điều hành không phải học sinh: không đưa vào lưới.
      if (participants.some((p) => p.identity === senderIdentity && p.isManager)) return;
      const parsed = parsePulse(payload);
      if (parsed) store.apply(senderIdentity, parsed);
    },
    [store]
  );

  /** Học sinh gửi nhịp tới host + người điều hành; không có người nhận thì bỏ (không phát cả phòng). */
  const publishPulse = useCallback(async (payload: PulsePayload, reliable: boolean): Promise<boolean> => {
    const publisher = publisherRef.current;
    if (!publisher) return false;
    const { hostId, selfIdentity, participants } = opts.current;
    const destinationIdentities = pulseDestinations({ hostId, selfIdentity, participants });
    if (destinationIdentities.length === 0) return false;
    return publisher(encodePulse(payload), { reliable, destinationIdentities });
  }, []);

  // Người rời phòng thì bỏ khỏi kho (danh sách rỗng là lúc chưa có dữ liệu nên bỏ qua).
  const idsKey = useMemo(() => options.participants.map((p) => p.identity).sort().join("|"), [options.participants]);
  useEffect(() => {
    if (!options.isManager || !idsKey) return;
    store.prune(new Set(idsKey.split("|")));
  }, [idsKey, options.isManager, store]);

  return { store, setPublisher, handlePacket, publishPulse };
}
