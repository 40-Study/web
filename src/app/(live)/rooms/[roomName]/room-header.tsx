"use client";

import { useConnectionState, useParticipants } from "@livekit/components-react";
import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { describeConnectionState, formatElapsed, resolveElapsedAnchor } from "./room-layout-rules";

export interface RoomHeaderInfo {
  /** Tên buổi học (title của session). */
  title?: string;
  /** Tên lớp, hiện dưới tên buổi. */
  className?: string;
  /** Giờ bắt đầu thật của buổi (ISO); vắng thì tính từ lúc vào phòng. */
  startedAt?: string;
}

/** Thanh tiêu đề gọn: tên buổi/lớp, trạng thái kết nối, thời gian đã học và số người trong phòng. */
export function RoomHeader({ title, className, startedAt }: RoomHeaderInfo) {
  const connection = describeConnectionState(useConnectionState());
  const count = useParticipants().length;
  const [joinedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsed = formatElapsed(now - resolveElapsedAnchor(startedAt, joinedAt));

  return (
    <header className="rl-header" data-testid="room-header">
      <div className="rl-header__titles">
        <span className="rl-header__title">{title || "Buổi học trực tuyến"}</span>
        {className && <span className="rl-header__subtitle">{className}</span>}
      </div>
      <div className="rl-header__meta">
        <span className="rl-time" title="Thời gian đã học" aria-label={`Đã học ${elapsed}`}>
          {elapsed}
        </span>
        <Badge variant="outline" className="rl-pill" data-tone={connection.tone} role="status" title={connection.label}>
          <span className="rl-pill__dot" aria-hidden="true" />
          <span>{connection.label}</span>
        </Badge>
        <Badge variant="outline" className="rl-pill" title="Số người trong phòng">
          <Users size={14} aria-hidden="true" />
          <span>{count}</span>
        </Badge>
      </div>
    </header>
  );
}
