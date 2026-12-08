"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CameraOff, EyeOff, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  buildPulseTiles,
  sortPulseTiles,
  summarizePulse,
  type PulseStudent,
  type PulseTile,
  type PulseTileStatus,
} from "@/lib/class-pulse";
import type { PulseStore } from "@/lib/class-pulse-store";
import { getInitials } from "@/lib/initials";
import { ClassPulseTimelineSection } from "./class-pulse-timeline-section";
import { HandRaiseQueueSection } from "./hand-raise-queue-section";
import type { HandRaiseQueue } from "./hand-raise-queue";
import { avatarColorClass } from "./room-layout-rules";

const STATUS_LABEL: Record<PulseTileStatus, string> = {
  focused: "Tập trung",
  drifting: "Lơ đễnh",
  distracted: "Mất tập trung",
  stale: "Mất tín hiệu",
  waiting: "Chưa có dữ liệu",
  off: "Đã tắt chia sẻ",
};
/** Đánh dấu lại mốc "mất tín hiệu" mà không cần có gói mới. */
const CLOCK_TICK_MS = 5000;

interface ClassPulsePanelProps {
  sessionId: string;
  store: PulseStore;
  /** Mọi người trong phòng; người điều hành bị loại khỏi lưới. */
  participants: readonly { identity: string; name: string; isManager?: boolean }[];
  handQueue: HandRaiseQueue;
  canActOnHands: boolean;
  onCallOn: (identity: string) => void;
  onLowerHand: (identity: string) => void;
  onClearHands: () => void;
  onClose: () => void;
}

function PulseTileCard({ tile }: { tile: PulseTile }) {
  const live = tile.status === "focused" || tile.status === "drifting" || tile.status === "distracted";
  return (
    <li className="rl-pulse-tile" data-status={tile.status} data-testid="pulse-tile">
      <div className="flex items-center gap-2">
        <span className={`rl-avatar ${avatarColorClass(tile.identity)}`} data-size="sm" style={{ ["--rl-avatar" as string]: "1.75rem" }} aria-hidden="true">
          {getInitials(tile.name)}
        </span>
        <span className="min-w-0 flex-1 truncate font-medium" title={tile.name}>
          {tile.name}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-1">
        <span className="font-semibold">{STATUS_LABEL[tile.status]}</span>
        {tile.focusScore !== null && tile.status !== "off" && <span className="text-muted-foreground">{tile.focusScore}</span>}
      </div>
      {live && (tile.tabHidden || !tile.cameraOn) && (
        <div className="flex flex-wrap gap-1">
          {tile.tabHidden && (
            <Badge variant="warning" className="gap-1 px-1.5">
              <EyeOff size={11} aria-hidden="true" />
              Rời tab
            </Badge>
          )}
          {!tile.cameraOn && (
            <Badge variant="outline" className="gap-1 px-1.5">
              <CameraOff size={11} aria-hidden="true" />
              Không bật camera
            </Badge>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * Ngăn "Nhịp lớp" của giáo viên: hàng chờ giơ tay + lưới trạng thái chú ý của từng học sinh (nhận realtime qua LiveKit).
 * Học sinh cần chú ý nhất nổi lên đầu; ô xám khi quá 45 giây không có gói mới.
 */
export function ClassPulsePanel({ sessionId, store, participants, handQueue, canActOnHands, onCallOn, onLowerHand, onClearHands, onClose }: ClassPulsePanelProps) {
  const records = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  // Có gói mới thì cũng làm mới mốc giờ để tuổi tín hiệu tính đúng ngay.
  useEffect(() => setNow(Date.now()), [records]);

  const students = useMemo<PulseStudent[]>(
    () => participants.filter((p) => !p.isManager).map((p) => ({ identity: p.identity, name: p.name })),
    [participants]
  );
  const tiles = useMemo(() => sortPulseTiles(buildPulseTiles(students, records, now)), [students, records, now]);
  const summary = useMemo(() => summarizePulse(tiles), [tiles]);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="class-pulse-panel">
      <div className="rl-plist__head">
        <span>Nhịp lớp</span>
        <Button type="button" variant="ghost" size="icon" className="rl-icon-btn" onClick={onClose} aria-label="Đóng nhịp lớp">
          <X size={18} aria-hidden="true" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <HandRaiseQueueSection queue={handQueue} canAct={canActOnHands} onCallOn={onCallOn} onLower={onLowerHand} onClear={onClearHands} />
        <ClassPulseTimelineSection sessionId={sessionId} />
        <section aria-label="Mức độ chú ý của lớp" className="px-3 py-2">
          <p className="text-sm font-semibold" role="status" data-testid="pulse-summary">
            Đang tập trung {summary.focused}/{summary.live}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[
              `${summary.drifting} lơ đễnh`,
              `${summary.distracted} mất tập trung`,
              `${summary.tabHidden} rời tab`,
              `${summary.cameraOff} không bật camera`,
              summary.noSignal > 0 ? `${summary.noSignal} chưa có tín hiệu` : null,
              summary.sharingOff > 0 ? `${summary.sharingOff} tắt chia sẻ` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {tiles.length === 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">Chưa có học sinh nào trong phòng.</p>
          ) : (
            <ul className="rl-pulse-grid" data-testid="pulse-grid">
              {tiles.map((tile) => (
                <PulseTileCard key={tile.identity} tile={tile} />
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Chỉ là trạng thái tổng hợp học sinh đồng ý chia sẻ, tính ngay trên máy các em. Không có hình ảnh nào được gửi tới bạn.
          </p>
        </section>
      </div>
    </div>
  );
}
