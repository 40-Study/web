"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/errors";
import { roomAiNotesService } from "@/services/study-attention.service";

/** 404 (backend not deployed yet) and 403 (not the teacher/host) mean the switch is not available. */
const unavailable = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 403);

/**
 * Teacher switch for room-wide AI note-taking. The server note-taker bot records every student and the
 * teacher while it is on; the room metadata change it triggers shows the badge to everyone.
 */
export function RoomAiNotesToggle({
  roomName,
  enabledFromRoom,
}: {
  roomName: string;
  /** Latest value pushed through the LiveKit room metadata; it wins over the initial fetch. */
  enabledFromRoom: boolean;
}) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState(false);
  const fromRoom = useRef(enabledFromRoom);
  fromRoom.current = enabledFromRoom;

  useEffect(() => {
    let alive = true;
    roomAiNotesService
      .get(roomName)
      // The room metadata is authoritative: a slow GET must not switch off what it already reported.
      .then((value) => alive && setEnabled(value || fromRoom.current))
      .catch((e) => alive && unavailable(e) && setHidden(true));
    return () => {
      alive = false;
    };
  }, [roomName]);
  useEffect(() => setEnabled(enabledFromRoom), [enabledFromRoom]);

  const toggle = async () => {
    const next = !enabled;
    setBusy(true);
    setError("");
    try {
      setEnabled(await roomAiNotesService.set(roomName, next));
    } catch (e) {
      if (unavailable(e)) {
        setHidden(true);
        return;
      }
      setError("Chưa đổi được chế độ ghi chép cả phòng. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

  if (hidden) return null;
  return (
    <div className="space-y-1">
      <label className="flex items-center justify-between gap-3 text-sm font-medium">
        <span>Ghi chép AI toàn phòng</span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={busy}
          onChange={() => void toggle()}
          className="size-5 accent-primary"
        />
      </label>
      <p className="text-sm text-muted-foreground">
        {enabled
          ? "AI máy chủ đang ghi chép lời giáo viên và học sinh đang bật mic. Mọi người trong phòng đều thấy thông báo."
          : "Bật để AI ghi chép lời giáo viên và học sinh đang bật mic; không lưu âm thanh, chỉ lưu văn bản."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
