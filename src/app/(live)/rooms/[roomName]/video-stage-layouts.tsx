"use client";

import { VideoTrack, type TrackReference, type TrackReferenceOrPlaceholder } from "@livekit/components-react";
import type { CSSProperties, ReactNode } from "react";
import type { Participant } from "livekit-client";
import { MonitorUp } from "lucide-react";
import { ParticipantCard } from "./participant-card";
import type { AvatarSize, StageLayout, WaitingState } from "./room-layout-rules";

export interface StageEntry {
  participant: Participant;
  trackRef?: TrackReferenceOrPlaceholder;
}

interface CardCellProps {
  entry: StageEntry;
  hostId?: string;
  size: AvatarSize;
}

function CardCell({ entry, hostId, size }: CardCellProps) {
  return (
    <div className="rl-cell">
      <ParticipantCard participant={entry.participant} trackRef={entry.trackRef} hostId={hostId} size={size} />
    </div>
  );
}

/** Màn hình đang chia sẻ: video giữ tỉ lệ gốc, nhãn tiếng Việt nằm trong khung (thay nhãn mặc định "'s screen" của LiveKit). */
function ScreenShareView({ screen, controls }: { screen: TrackReference; controls?: ReactNode }) {
  const owner = screen.participant.name || screen.participant.identity;
  const label = `Màn hình của ${owner}${screen.participant.isLocal ? " (Bạn)" : ""}`;
  return (
    <div className="rl-screen__view">
      <VideoTrack trackRef={screen} className="rl-screen__video" />
      {/* Nhãn và nút điều khiển nằm ở góc trên bên phải: góc dưới trái dành cho thẻ hiệu chuẩn camera và thanh công cụ nổi. */}
      <div className="rl-screen__bar">
        <span className="rl-screen__label" title={label}>
          <MonitorUp size={14} aria-hidden="true" />
          <span className="rl-card__name">{label}</span>
        </span>
        {controls}
      </div>
    </div>
  );
}

export function WaitingNotice({ state }: { state: WaitingState }) {
  return (
    <div className="rl-waiting" role="status" data-testid="waiting-state">
      <div className="rl-waiting__title">{state.title}</div>
      <div className="rl-waiting__detail">{state.detail}</div>
    </div>
  );
}

/** Một người: thẻ ở giữa, kích thước tối đa cố định, kèm thông báo chờ nếu có. */
export function SingleLayout({ entry, hostId, waiting }: { entry: StageEntry; hostId?: string; waiting: WaitingState | null }) {
  return (
    <div className="rl-center">
      <CardCell entry={entry} hostId={hostId} size="lg" />
      {waiting && <WaitingNotice state={waiting} />}
    </div>
  );
}

/** Nhiều người: lưới theo số cột đã tính sẵn, ô giữ tỉ lệ 16:9 và không bao giờ tràn khỏi vùng chứa. */
export function GridLayout({ entries, hostId, layout }: { entries: StageEntry[]; hostId?: string; layout: StageLayout }) {
  return (
    <div className="rl-grid" style={{ "--rl-cols": layout.columns } as CSSProperties} data-scroll={layout.scrolls}>
      {entries.map((entry) => (
        <CardCell key={entry.participant.identity} entry={entry} hostId={hostId} size={layout.avatarSize} />
      ))}
    </div>
  );
}

/** Chia sẻ màn hình là nội dung chính; người tham gia thu gọn thành một dải bên cạnh (hoặc bên dưới trên mobile). */
export function ScreenLayout({
  screen,
  entries,
  hostId,
  controls,
}: {
  screen: TrackReference;
  entries: StageEntry[];
  hostId?: string;
  controls?: ReactNode;
}) {
  return (
    <div className="rl-screen">
      <div className="rl-screen__main" data-testid="screen-share-main">
        <ScreenShareView screen={screen} controls={controls} />
      </div>
      {entries.length > 0 && (
        <div className="rl-strip" data-testid="participant-strip">
          {entries.map((entry) => (
            <CardCell key={entry.participant.identity} entry={entry} hostId={hostId} size="sm" />
          ))}
        </div>
      )}
    </div>
  );
}

/** Hình thu nhỏ khi học sinh mở bài tập: ưu tiên màn hình chia sẻ, không thì người đầu tiên. */
export function PipLayout({ screen, entry, hostId }: { screen?: TrackReference; entry?: StageEntry; hostId?: string }) {
  if (screen) {
    return (
      <div className="rl-pip-fill">
        <ScreenShareView screen={screen} />
      </div>
    );
  }
  if (!entry) return null;
  return (
    <div className="rl-pip-fill">
      <CardCell entry={entry} hostId={hostId} size="sm" />
    </div>
  );
}
