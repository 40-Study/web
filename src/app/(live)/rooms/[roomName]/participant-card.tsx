"use client";

import {
  VideoTrack,
  isTrackReference,
  useIsMuted,
  useIsSpeaking,
  type TrackReferenceOrPlaceholder,
} from "@livekit/components-react";
import { Track, type Participant } from "livekit-client";
import { Mic, MicOff } from "lucide-react";
import { getInitials } from "@/lib/initials";
import { Badge } from "@/components/ui/badge";
import { avatarColorClass, resolveParticipantDisplay, type AvatarSize } from "./room-layout-rules";

export interface ParticipantCardProps {
  participant: Participant;
  /** Track camera của người này (hoặc placeholder khi chưa có camera). */
  trackRef?: TrackReferenceOrPlaceholder;
  hostId?: string;
  size: AvatarSize;
}

/**
 * Một thẻ người tham gia dùng cho MỌI trường hợp: có camera thì hiện video, chưa có camera hoặc đã tắt thì hiện
 * avatar chữ cái đầu. Tên, vai trò và trạng thái mic luôn nằm trong thẻ (cắt bằng dấu ba chấm, không tràn ra ngoài).
 */
export function ParticipantCard({ participant, trackRef, hostId, size }: ParticipantCardProps) {
  const micMuted = useIsMuted({ participant, source: Track.Source.Microphone });
  const speaking = useIsSpeaking(participant);
  const display = resolveParticipantDisplay({
    name: participant.name,
    identity: participant.identity,
    hostId,
    isLocal: participant.isLocal,
  });
  const showVideo =
    !!trackRef &&
    isTrackReference(trackRef) &&
    trackRef.source === Track.Source.Camera &&
    !trackRef.publication.isMuted &&
    !!trackRef.publication.track;
  const isTeacher = display.role === "teacher";
  const micLabel = micMuted ? "Mic đang tắt" : "Mic đang bật";

  return (
    <div className="rl-card" data-size={size} data-speaking={speaking} data-role={display.role} data-testid="participant-card">
      {showVideo ? (
        <VideoTrack trackRef={trackRef} className="rl-card__video" />
      ) : (
        <div className="rl-card__placeholder">
          <div
            className={`rl-avatar ${avatarColorClass(participant.identity || display.name)}`}
            data-size={size}
            aria-hidden="true"
          >
            {getInitials(participant.name || participant.identity || "?")}
          </div>
        </div>
      )}
      <div className="rl-card__meta">
        <span className="rl-card__mic" data-muted={micMuted && isTeacher} role="img" aria-label={micLabel} title={micLabel}>
          {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
        </span>
        <span className="rl-card__name" title={display.name}>
          {display.name}
        </span>
        {(isTeacher || size === "lg") && <Badge className="rl-chip">{display.roleLabel}</Badge>}
      </div>
    </div>
  );
}
