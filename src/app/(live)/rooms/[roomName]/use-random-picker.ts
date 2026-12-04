'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { classManageKeys } from '@/hooks/queries/use-class-manage';
import { queryClient } from '@/lib/query-client';
import { classService } from '@/services/class.service';
import {
  RANDOM_SPIN_MS,
  classCandidates,
  inRoomCandidates,
  pickIndex,
  type PickCandidate,
  type RandomPickMode,
} from './random-picker';

/** Một lượt quay: danh sách đóng băng lúc bấm quay + ô trúng. `nonce` đổi mỗi lượt để bánh xe quay lại. */
export interface RandomWheelSpin {
  candidates: PickCandidate[];
  index: number;
  jitter: number;
  nonce: number;
}

/** Gói `type: 'random'` từ host; mọi field đều có thể thiếu (client cũ gửi ít field hơn). */
export interface RandomEvent {
  type?: string;
  action?: string;
  name?: unknown;
  names?: unknown;
  index?: unknown;
  jitter?: unknown;
  position?: { x: number; y: number };
}

type Broadcast = MutableRefObject<((event: unknown) => void) | null>;

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * Trạng thái và thao tác của công cụ "Quay tên" trong phòng live.
 *
 * Gói LiveKit giữ tương thích định dạng cũ (`{ type: 'random', action: 'show'|'hide'|'spin'|'result'|'move' }`):
 * `spin` mang thêm `names` (danh sách trên bánh xe) + `index` + `jitter` để bánh xe phía HS dừng đúng ô; `result` vẫn
 * mang `name`. Client cũ bỏ qua field lạ và vẫn hiện tên trúng khi nhận `result`.
 */
export function useRandomPicker({
  participants,
  hostId,
  selfId,
  isHost,
  classId,
  broadcastRef,
  rand = Math.random,
}: {
  participants: PickCandidate[];
  hostId: string | null;
  selfId: string | null;
  isHost: boolean;
  classId: string | null;
  broadcastRef: Broadcast;
  rand?: () => number;
}) {
  const [show, setShow] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [position, setPosition] = useState({ x: 150, y: 150 });
  const [mode, setModeState] = useState<RandomPickMode>('room');
  const [spin, setSpin] = useState<RandomWheelSpin | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hasClass = !!classId && classId !== NIL_UUID;
  // Danh sách lớp chỉ tải khi host mở công cụ quay — HS không cần (và có thể không có quyền).
  // Truyền thẳng queryClient dùng chung (cùng client với QueryClientProvider) như các chỗ khác trong RoomClient, để phòng
  // live không phụ thuộc Provider. Khoá query trùng useClassStudentsById nên dùng chung cache với trang quản lý lớp.
  const rosterClassId = isHost && show && hasClass ? classId! : '';
  const rosterQuery = useQuery(
    {
      queryKey: classManageKeys.students(rosterClassId),
      queryFn: () => classService.listStudentsByClassId(rosterClassId),
      enabled: !!rosterClassId,
      staleTime: 60_000,
    },
    queryClient,
  );
  const rosterItems = rosterQuery.data?.items;
  const roster = useMemo(() => (rosterItems ? classCandidates(rosterItems) : null), [rosterItems]);
  const rosterIds = useMemo(() => (roster ? new Set(roster.map((s) => s.identity)) : null), [roster]);

  const effectiveMode: RandomPickMode = hasClass ? mode : 'room';

  const liveCandidates = useMemo<PickCandidate[]>(() => {
    if (!isHost) return inRoomCandidates(participants, { hostId });
    if (effectiveMode === 'class') return roster ?? [];
    return inRoomCandidates(participants, { hostId, selfId, rosterIds });
  }, [isHost, effectiveMode, roster, participants, hostId, selfId, rosterIds]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const reset = useCallback(() => {
    clearTimer();
    setResult(null);
    setSpinning(false);
    setSpin(null);
  }, [clearTimer]);

  const toggle = useCallback(() => {
    if (show) {
      setShow(false);
      reset();
      broadcastRef.current?.({ type: 'random', action: 'hide' });
    } else {
      setShow(true);
      reset();
      broadcastRef.current?.({ type: 'random', action: 'show', position });
    }
  }, [show, position, reset, broadcastRef]);

  const close = useCallback(() => {
    if (isHost) broadcastRef.current?.({ type: 'random', action: 'hide' });
    setShow(false);
    reset();
  }, [isHost, reset, broadcastRef]);

  const setMode = useCallback(
    (next: RandomPickMode) => {
      if (spinning) return;
      setModeState(next);
      setResult(null);
      setSpin(null);
    },
    [spinning],
  );

  const pick = useCallback(() => {
    if (!isHost || spinning) return;
    const candidates = liveCandidates;
    const index = pickIndex(candidates.length, rand);
    if (index < 0) return;
    const jitter = rand() * 0.8 - 0.4;
    const winner = candidates[index].name;
    setSpin({ candidates, index, jitter, nonce: Date.now() });
    setSpinning(true);
    setResult(null);
    broadcastRef.current?.({
      type: 'random',
      action: 'spin',
      names: candidates.map((c) => c.name),
      index,
      jitter,
    });
    clearTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setSpinning(false);
      setResult(winner);
      broadcastRef.current?.({ type: 'random', action: 'result', name: winner, index });
    }, RANDOM_SPIN_MS);
  }, [isHost, spinning, liveCandidates, rand, clearTimer, broadcastRef]);

  const move = useCallback(
    (pos: { x: number; y: number }) => {
      setPosition(pos);
      broadcastRef.current?.({ type: 'random', action: 'move', position: pos });
    },
    [broadcastRef],
  );

  /** Xử lý gói `type: 'random'` nhận từ host (phía HS). */
  const handleEvent = useCallback((event: RandomEvent) => {
    if (event.action === 'show') {
      setShow(true);
      setResult(null);
      setSpinning(false);
      setSpin(null);
      if (event.position) setPosition(event.position);
    } else if (event.action === 'hide') {
      setShow(false);
      setResult(null);
      setSpinning(false);
      setSpin(null);
    } else if (event.action === 'spin') {
      setShow(true);
      setSpinning(true);
      setResult(null);
      const { names, index } = event;
      if (Array.isArray(names) && typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < names.length) {
        setSpin({
          candidates: names.map((n, i) => ({ identity: `pick-${i}`, name: String(n) })),
          index,
          jitter: typeof event.jitter === 'number' ? event.jitter : 0,
          nonce: Date.now(),
        });
      }
    } else if (event.action === 'result') {
      setSpinning(false);
      setResult(typeof event.name === 'string' ? event.name : null);
    } else if (event.action === 'move' && event.position) {
      setPosition(event.position);
    }
  }, []);

  const rosterState: 'idle' | 'loading' | 'error' | 'ready' = !hasClass
    ? 'idle'
    : rosterQuery.isError
      ? 'error'
      : roster
        ? 'ready'
        : rosterQuery.isFetching || rosterQuery.isLoading
          ? 'loading'
          : 'idle';

  let emptyMessage = 'Chưa có học sinh';
  if (isHost && effectiveMode === 'class') {
    if (rosterState === 'loading') emptyMessage = 'Đang tải danh sách lớp…';
    else if (rosterState === 'error') emptyMessage = 'Không tải được danh sách lớp';
    else emptyMessage = 'Lớp chưa có học sinh';
  } else if (isHost) {
    emptyMessage = 'Chưa có học sinh trong phòng';
  }

  return {
    show,
    result,
    spinning,
    position,
    mode: effectiveMode,
    hasClass,
    spin,
    /** Danh sách hiện trên bánh xe: lượt quay gần nhất (đóng băng), không thì danh sách hiện tại. */
    wheelCandidates: spin?.candidates ?? liveCandidates,
    liveCandidates,
    emptyMessage,
    toggle,
    close,
    setMode,
    pick,
    move,
    handleEvent,
  };
}
