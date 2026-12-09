"use client";

import { useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { useCallback, useEffect, useState } from "react";
import { parseStudentScreenShareEnabled } from "@/lib/room-screen-share-setting";
import { livestreamService } from "@/services/livestream.service";

/**
 * Cài đặt "cho phép học viên chia sẻ màn hình" của buổi. Đọc từ metadata phòng LiveKit nên người vào muộn thấy ngay đúng
 * trạng thái và mọi client đổi theo lúc giáo viên bật/tắt. `setEnabled` (chỉ người điều hành, backend kiểm quyền) gọi REST
 * rồi cập nhật cục bộ luôn, không chờ sự kiện metadata quay về.
 */
export function useStudentScreenShareSetting(sessionId?: string) {
  const room = useRoomContext();
  const [enabled, setEnabledState] = useState(() => parseStudentScreenShareEnabled(room.metadata));
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const sync = (metadata?: string) => setEnabledState(parseStudentScreenShareEnabled(metadata ?? room.metadata));
    sync(room.metadata);
    room.on(RoomEvent.RoomMetadataChanged, sync);
    room.on(RoomEvent.Connected, sync);
    return () => {
      room.off(RoomEvent.RoomMetadataChanged, sync);
      room.off(RoomEvent.Connected, sync);
    };
  }, [room]);

  const setEnabled = useCallback(
    async (next: boolean): Promise<boolean> => {
      if (!sessionId) return false;
      setPending(true);
      try {
        await livestreamService.setStudentScreenShare(sessionId, next);
        setEnabledState(next);
        return true;
      } catch {
        return false;
      } finally {
        setPending(false);
      }
    },
    [sessionId],
  );

  return { enabled, pending, setEnabled };
}
