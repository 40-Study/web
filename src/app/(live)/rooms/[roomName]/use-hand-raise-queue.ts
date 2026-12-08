"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { toast } from "sonner";
import { loadRaisedHand, saveRaisedHand } from "./hand-raise-persistence";
import {
  acceptedRaisedAt,
  buildQueueMessage,
  clearQueue,
  lowerHand,
  parseQueueMessage,
  positionOf,
  pruneAbsent,
  raiseHand,
  type HandRaiseEntry,
  type HandRaiseQueue,
} from "./hand-raise-queue";

type Broadcast = (event: object) => void;

interface Participant {
  identity: string;
  name: string;
  isManager?: boolean;
}

export interface UseHandRaiseQueueOptions {
  isHost: boolean;
  hostId: string | null;
  selfIdentity: string | null;
  selfName: string;
  /** Mã phòng: tay đang giơ của học sinh được lưu theo phòng để sống sót qua việc tải lại trang. */
  roomId?: string;
  participants: readonly Participant[];
  broadcastRef: MutableRefObject<Broadcast | null>;
  /** Host: có người vừa giơ tay (phát tiếng chuông). */
  onNewHand?: (name: string) => void;
}

/** Sau khi có người vào phòng, chờ một chút cho kênh dữ liệu của họ mở rồi mới phát lại hàng. */
const REBROADCAST_DELAY_MS = 1000;
const REANNOUNCE_DELAY_MS = 500;

/**
 * Hàng chờ giơ tay của cả phòng. Host giữ nguồn sự thật: nhận `hand_raised` (danh tính từ LiveKit), sắp theo giờ nhận,
 * rồi phát `hand_queue` cho mọi người; phát lại khi có người vào để người vào muộn khớp trạng thái. Học sinh chỉ đọc
 * vị trí của mình và gửi giơ/hạ tay; mất host rồi vào lại thì tự gửi lại yêu cầu.
 */
export function useHandRaiseQueue(options: UseHandRaiseQueueOptions) {
  const opts = useRef(options);
  opts.current = options;
  const queueRef = useRef<HandRaiseQueue>([]);
  const [queue, setQueueState] = useState<HandRaiseQueue>([]);
  const [myRaised, setMyRaised] = useState(false);
  const myRaisedRef = useRef(false);
  /** Mốc giơ tay host đã phát cho chính mình; gửi kèm khi host vào lại để giữ vị trí cũ trong hàng. */
  const myRaisedAtRef = useRef<number | null>(null);
  const [lastRaised, setLastRaised] = useState<HandRaiseEntry | null>(null);

  const setQueue = useCallback((next: HandRaiseQueue) => {
    queueRef.current = next;
    setQueueState(next);
  }, []);
  /** Lưu (hoặc xoá) tay đang giơ của học sinh; host không giơ tay nên không lưu. */
  const persistHand = useCallback(() => {
    const { roomId, isHost } = opts.current;
    if (!roomId || isHost) return;
    saveRaisedHand(roomId, myRaisedRef.current ? { raisedAt: myRaisedAtRef.current } : null);
  }, []);
  const setIntent = useCallback(
    (raised: boolean) => {
      myRaisedRef.current = raised;
      setMyRaised(raised);
      persistHand();
    },
    [persistHand]
  );
  const setRaisedAt = useCallback(
    (raisedAt: number | null) => {
      myRaisedAtRef.current = raisedAt;
      persistHand();
    },
    [persistHand]
  );

  // Học sinh tải lại trang: khôi phục tay đang giơ (sau khi hydrate). Hiệu ứng "host có mặt" bên dưới sẽ tự gửi lại kèm
  // mốc cũ, nên vị trí trong hàng được giữ như khi host tải lại.
  const roomId = options.roomId;
  useEffect(() => {
    if (!roomId || opts.current.isHost) return;
    const saved = loadRaisedHand(roomId);
    if (!saved) return;
    myRaisedAtRef.current = saved.raisedAt;
    myRaisedRef.current = true;
    setMyRaised(true);
  }, [roomId]);

  /** Gửi lại tay đang giơ kèm mốc host đã phát (nếu có) để host mới giữ đúng vị trí cũ. */
  const reannounceRaised = useCallback(() => {
    const { broadcastRef, selfName } = opts.current;
    const raisedAt = myRaisedAtRef.current;
    broadcastRef.current?.({ type: "hand_raised", name: selfName, raised: true, ...(raisedAt !== null && { raisedAt }) });
  }, []);

  const broadcastQueue = useCallback((next: HandRaiseQueue, dismissed: string[] = [], called: string | null = null) => {
    opts.current.broadcastRef.current?.(buildQueueMessage(next, dismissed, called));
  }, []);

  const handleEvent = useCallback(
    (event: any): boolean => {
      const { isHost, hostId, selfIdentity, participants, onNewHand } = opts.current;
      if (event?.type === "hand_raised") {
        const identity = typeof event.senderIdentity === "string" ? event.senderIdentity : "";
        // Người điều hành (kể cả đồng giảng viên) không xếp hàng xin phát biểu.
        if (!isHost || !identity || identity === selfIdentity || participants.some((p) => p.identity === identity && p.isManager)) return true;
        if (!event.raised) {
          const next = lowerHand(queueRef.current, identity);
          if (next !== queueRef.current) setQueue(next);
          broadcastQueue(next);
          return true;
        }
        const name = participants.find((p) => p.identity === identity)?.name || (typeof event.name === "string" && event.name) || identity;
        const entry: HandRaiseEntry = { identity, name, raisedAt: acceptedRaisedAt(event.raisedAt, Date.now()) };
        const next = raiseHand(queueRef.current, entry);
        const added = next !== queueRef.current;
        setQueue(next);
        if (added) {
          setLastRaised(entry);
          onNewHand?.(name);
        }
        broadcastQueue(next);
        return true;
      }
      if (event?.type === "hand_queue_request") {
        if (isHost) broadcastQueue(queueRef.current);
        return true;
      }
      if (event?.type === "hand_queue") {
        const message = parseQueueMessage(event);
        // Chỉ nhận từ host (danh tính LiveKit thật); host tự giữ hàng nên không nhận lại gói của chính mình.
        if (!message || isHost || !hostId || event.senderIdentity !== hostId) return true;
        setQueue(message.queue);
        const mine = message.queue.find((e) => e.identity === selfIdentity);
        if (mine) {
          setRaisedAt(mine.raisedAt);
          setIntent(true);
        } else if (selfIdentity && message.dismissed.includes(selfIdentity)) {
          setRaisedAt(null);
          setIntent(false);
        } else if (myRaisedRef.current) {
          // Đang giơ tay mà hàng của host không có mình: host vừa tải lại trang (hàng rỗng). Tải lại nhanh thì học sinh
          // không kịp thấy host rời phòng, nên không thể chỉ dựa vào lúc host "vào lại"; gửi lại ngay khi thấy lệch.
          reannounceRaised();
        }
        if (selfIdentity && message.called === selfIdentity) toast.success("Giáo viên mời bạn phát biểu.", { id: "hand-called" });
        return true;
      }
      return false;
    },
    [broadcastQueue, reannounceRaised, setIntent, setQueue, setRaisedAt]
  );

  // Host: người rời phòng bị bỏ khỏi hàng; người mới vào thì phát lại hàng (hiện trạng) cho họ.
  const idsKey = useMemo(() => options.participants.map((p) => p.identity).sort().join("|"), [options.participants]);
  const knownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!options.isHost) {
      knownIds.current = null;
      return;
    }
    const present = new Set(idsKey ? idsKey.split("|") : []);
    const pruned = pruneAbsent(queueRef.current, present);
    if (pruned !== queueRef.current) {
      setQueue(pruned);
      broadcastQueue(pruned);
    }
    const previous = knownIds.current;
    knownIds.current = present;
    const someoneNew = [...present].some((id) => !previous?.has(id) && id !== options.selfIdentity);
    if (!someoneNew) return;
    const timer = setTimeout(() => broadcastQueue(queueRef.current), REBROADCAST_DELAY_MS);
    return () => clearTimeout(timer);
  }, [idsKey, options.isHost, options.selfIdentity, broadcastQueue, setQueue]);

  // Không phải host: khi host (lại) có mặt, xin hàng hiện tại hoặc gửi lại tay đang giơ (host mới vào có hàng rỗng).
  const hostPresent = !options.isHost && !!options.hostId && options.participants.some((p) => p.identity === options.hostId);
  useEffect(() => {
    if (!hostPresent) return;
    const timer = setTimeout(() => {
      if (myRaisedRef.current) reannounceRaised();
      else opts.current.broadcastRef.current?.({ type: "hand_queue_request" });
    }, REANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [hostPresent, reannounceRaised]);

  const toggleMyHand = useCallback(() => {
    const next = !myRaisedRef.current;
    myRaisedAtRef.current = null;
    setIntent(next); // lưu luôn mốc null: host chưa xác nhận mốc mới
    opts.current.broadcastRef.current?.({ type: "hand_raised", name: opts.current.selfName, raised: next });
  }, [setIntent]);

  const dismiss = useCallback(
    (identities: string[], called: string | null = null) => {
      let next = queueRef.current;
      for (const id of identities) next = lowerHand(next, id);
      setQueue(next);
      broadcastQueue(next, identities, called);
    },
    [broadcastQueue, setQueue]
  );
  const callOn = useCallback((identity: string) => dismiss([identity], identity), [dismiss]);
  const lower = useCallback((identity: string) => dismiss([identity]), [dismiss]);
  const clear = useCallback(() => {
    const ids = queueRef.current.map((e) => e.identity);
    setQueue(clearQueue(queueRef.current));
    broadcastQueue([], ids);
  }, [broadcastQueue, setQueue]);

  const dismissLastRaised = useCallback(() => setLastRaised(null), []);
  const visibleLastRaised = lastRaised && queue.some((e) => e.identity === lastRaised.identity) ? lastRaised : null;

  return {
    queue,
    handleEvent,
    myRaised,
    myPosition: positionOf(queue, options.selfIdentity),
    toggleMyHand,
    callOn,
    lower,
    clear,
    lastRaised: visibleLastRaised,
    dismissLastRaised,
  };
}
