"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { classService } from "@/services/class.service";
import {
  buildCandidates,
  pickWinnerIndex,
  SPIN_DURATION_MS,
  type PickerMode,
  type PickerPerson,
  type RosterStatus,
} from "./random-picker-logic";

const ROSTER_PAGE_SIZE = 100;
const ROSTER_MAX_PAGES = 10;

interface Wheel {
  items: PickerPerson[];
  winnerIndex: number | null;
  /** Tăng mỗi lần quay để modal biết cần tính góc mới (kể cả khi trúng cùng một người). */
  spinId: number;
}

/** Tải hết học sinh của lớp (API trả tối đa 100/trang). */
async function fetchClassRoster(classId: string): Promise<PickerPerson[]> {
  const all: PickerPerson[] = [];
  for (let page = 1; page <= ROSTER_MAX_PAGES; page++) {
    const batch = await classService.getStudentsByClassId(classId, page);
    all.push(...batch.map((s) => ({ identity: s.student_id, name: s.name || s.student_id })));
    if (batch.length < ROSTER_PAGE_SIZE) break;
  }
  return all;
}

/**
 * Công cụ "Quay ngẫu nhiên" của phòng live: giáo viên chọn quay trong cả lớp hoặc chỉ học sinh đang trong phòng, kết quả
 * và vị trí kim được đồng bộ cho mọi người qua kênh dữ liệu. Người trúng được chọn MỘT lần ở host rồi gửi kèm chỉ số ô,
 * nên bánh xe của mọi người dừng đúng ô đó.
 */
export function useRandomPicker({
  isHost,
  hostId,
  classId,
  participants,
  broadcastRef,
}: {
  isHost: boolean;
  hostId: string | null;
  classId: string | null;
  participants: PickerPerson[];
  broadcastRef: MutableRefObject<((event: any) => void) | null>;
}) {
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ x: 150, y: 150 });
  const [mode, setMode] = useState<PickerMode>("room");
  const [roster, setRoster] = useState<PickerPerson[] | null>(null);
  const [rosterStatus, setRosterStatus] = useState<RosterStatus>("idle");
  const [rosterReloadKey, setRosterReloadKey] = useState(0);
  const [wheel, setWheel] = useState<Wheel>({ items: [], winnerIndex: null, spinId: 0 });
  const [result, setResult] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);

  const broadcast = useCallback((event: Record<string, unknown>) => broadcastRef.current?.({ type: "random", ...event }), [broadcastRef]);

  // Host tải danh sách lớp khi mở công cụ (cả hai chế độ cần: "Cả lớp" lấy làm bánh xe, "Trong phòng" dùng để loại GV).
  useEffect(() => {
    if (!show || !isHost) return;
    if (!classId) {
      setRosterStatus("unavailable");
      return;
    }
    let cancelled = false;
    setRosterStatus("loading");
    fetchClassRoster(classId)
      .then((list) => {
        if (cancelled) return;
        setRoster(list);
        setRosterStatus("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setRoster(null);
        setRosterStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [show, isHost, classId, rosterReloadKey]);

  const candidates = useMemo(
    () => buildCandidates({ mode, participants, hostId, roster }),
    [mode, participants, hostId, roster],
  );

  // Đang quay hoặc đang hiện kết quả thì giữ nguyên bánh xe đã quay (đổi ô giữa chừng làm kim lệch).
  const items = isHost && !spinning && result === null ? candidates : wheel.items;

  // Hết thời gian quay: dừng, hiện tên trúng. Một timer duy nhất, dọn khi rời phòng/đóng công cụ/quay lại.
  const wheelRef = useRef(wheel);
  wheelRef.current = wheel;
  useEffect(() => {
    if (!spinning) return;
    const timer = setTimeout(() => {
      const { items: spun, winnerIndex } = wheelRef.current;
      const name = winnerIndex !== null ? spun[winnerIndex]?.name ?? null : null;
      setSpinning(false);
      setResult(name);
      if (isHost && name) broadcast({ action: "result", name });
    }, SPIN_DURATION_MS);
    return () => clearTimeout(timer);
  }, [spinning, wheel.spinId, isHost, broadcast]);

  // Người trong phòng/roster đổi khi bảng đang mở (vào/ra phòng, roster tải xong): gửi lại danh sách ô để học sinh thấy
  // đúng bánh xe của giáo viên. Không gửi khi đang quay hoặc đang hiện kết quả (bánh xe đã chốt).
  const lastSentKeyRef = useRef<string | null>(null);
  const candidatesKey = candidates.map((c) => c.identity).join("|");
  useEffect(() => {
    if (!show || !isHost || spinning || result !== null) return;
    if (lastSentKeyRef.current === candidatesKey) return;
    lastSentKeyRef.current = candidatesKey;
    broadcast({ action: "items", items: candidates });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, isHost, spinning, result, candidatesKey, broadcast]);

  const toggle = useCallback(() => {
    if (show) {
      setShow(false);
      setSpinning(false);
      setResult(null);
      lastSentKeyRef.current = null;
      broadcast({ action: "hide" });
    } else {
      setShow(true);
      setResult(null);
      setSpinning(false);
      lastSentKeyRef.current = candidatesKey;
      broadcast({ action: "show", position, items: candidates });
    }
  }, [show, position, candidates, candidatesKey, broadcast]);

  const close = useCallback(() => {
    lastSentKeyRef.current = null;
    if (isHost) broadcast({ action: "hide" });
    setShow(false);
    setSpinning(false);
    setResult(null);
  }, [isHost, broadcast]);

  const changeMode = useCallback(
    (next: PickerMode) => {
      if (spinning || next === mode) return;
      setMode(next);
      setResult(null);
      const nextItems = buildCandidates({ mode: next, participants, hostId, roster });
      lastSentKeyRef.current = nextItems.map((c) => c.identity).join("|");
      broadcast({ action: "items", items: nextItems });
    },
    [spinning, mode, participants, hostId, roster, broadcast],
  );

  const spin = useCallback(() => {
    if (!isHost || spinning || candidates.length === 0) return;
    const winnerIndex = pickWinnerIndex(candidates.length);
    setWheel((prev) => ({ items: candidates, winnerIndex, spinId: prev.spinId + 1 }));
    setResult(null);
    setSpinning(true);
    broadcast({ action: "spin", items: candidates, winnerIndex, name: candidates[winnerIndex].name });
  }, [isHost, spinning, candidates, broadcast]);

  const movePosition = useCallback(
    (pos: { x: number; y: number }) => {
      setPosition(pos);
      broadcast({ action: "move", position: pos });
    },
    [broadcast],
  );

  /** Nhận sự kiện `random` từ host (học sinh và giáo viên khác). Trả true nếu đã xử lý. */
  const handleEvent = useCallback((event: any): boolean => {
    if (event?.type !== "random") return false;
    const incomingItems: PickerPerson[] | undefined = Array.isArray(event.items) ? event.items : undefined;
    if (event.action === "show") {
      setShow(true);
      setResult(null);
      setSpinning(false);
      if (event.position) setPosition(event.position);
      if (incomingItems) setWheel((prev) => ({ ...prev, items: incomingItems, winnerIndex: null }));
    } else if (event.action === "hide") {
      setShow(false);
      setSpinning(false);
      setResult(null);
    } else if (event.action === "items") {
      setResult(null);
      if (incomingItems) setWheel((prev) => ({ ...prev, items: incomingItems, winnerIndex: null }));
    } else if (event.action === "spin") {
      const winnerIndex = typeof event.winnerIndex === "number" ? event.winnerIndex : null;
      setShow(true);
      setResult(null);
      setWheel((prev) => ({ items: incomingItems ?? prev.items, winnerIndex, spinId: prev.spinId + 1 }));
      setSpinning(winnerIndex !== null);
    } else if (event.action === "result") {
      setSpinning(false);
      setResult(event.name ?? null);
    } else if (event.action === "move" && event.position) {
      setPosition(event.position);
    }
    return true;
  }, []);

  return {
    show,
    toggle,
    close,
    handleEvent,
    modalProps: {
      isHost,
      items,
      winnerIndex: wheel.winnerIndex,
      spinId: wheel.spinId,
      position,
      mode,
      rosterStatus,
      onModeChange: changeMode,
      onReloadRoster: () => setRosterReloadKey((k) => k + 1),
      onPick: spin,
      onClose: close,
      onPositionChange: isHost ? movePosition : undefined,
      result,
      isSpinning: spinning,
    },
  };
}
