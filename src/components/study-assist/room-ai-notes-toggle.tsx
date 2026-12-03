"use client";

import { useEffect, useState } from "react";
import { roomAiNotesService } from "@/services/study-attention.service";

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

  useEffect(() => {
    let alive = true;
    roomAiNotesService
      .get(roomName)
      .then((value) => alive && setEnabled(value))
      .catch(() => {});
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
    } catch {
      setError("Chưa đổi được chế độ ghi chép cả phòng. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  };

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
