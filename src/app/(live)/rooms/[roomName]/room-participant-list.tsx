"use client";

import { useLocalParticipant, useParticipants } from "@livekit/components-react";
import { useState } from "react";
import { Mic, MicOff, VideoOff, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/error-messages";
import { getInitials } from "@/lib/initials";
import { avatarColorClass } from "./room-layout-rules";
import { KickParticipantButton } from "./kick-participant-button";
import { isManagerParticipant } from "./room-manager";
import { livestreamClassroomService } from "@/services/livestream-classroom.service";

interface Row {
  identity: string;
  name: string;
  isLocal: boolean;
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  /** Host, đồng giảng viên hoặc trợ giảng: hiện nhãn "Giáo viên" và không bị tắt mic/camera. */
  isManager: boolean;
}

/** Danh sách người tham gia trong ngăn bên: giáo viên trước, rồi chính mình, còn lại theo bảng chữ cái. */
export function RoomParticipantList({ onClose, hostId, sessionId, canModerate = false }: { onClose: () => void; hostId?: string; sessionId?: string; canModerate?: boolean }) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mute = async (identity: string, source: "microphone" | "camera") => {
    if (!sessionId || !canModerate || pending) return;
    setPending(true);
    setError(null);
    try {
      await livestreamClassroomService.muteParticipant(sessionId, identity, source);
    } catch {
      setError("Không tắt được thiết bị của học sinh. Vui lòng thử lại.");
    } finally {
      setPending(false);
    }
  };

  const kick = async (identity: string, name: string) => {
    if (!sessionId || !canModerate || pending) return;
    setPending(true);
    try {
      await livestreamClassroomService.kickParticipant(sessionId, identity);
      toast.success(`Đã mời ${name} ra khỏi lớp.`);
    } catch (e) {
      toast.error(getErrorMessage(e, `Không mời được ${name} ra khỏi lớp. Vui lòng thử lại.`));
    } finally {
      setPending(false);
    }
  };

  const rows: Row[] = [
    {
      identity: localParticipant.identity,
      name: localParticipant.name || localParticipant.identity || "Bạn",
      isLocal: true,
      isMicEnabled: localParticipant.isMicrophoneEnabled,
      isCameraEnabled: localParticipant.isCameraEnabled,
      isManager: isManagerParticipant(localParticipant, hostId),
    },
    ...participants
      .filter((p) => p.identity !== localParticipant.identity)
      .map((p) => ({ identity: p.identity, name: p.name || p.identity, isLocal: false, isMicEnabled: p.isMicrophoneEnabled, isCameraEnabled: p.isCameraEnabled, isManager: isManagerParticipant(p, hostId) })),
  ];

  rows.sort((a, b) => {
    const aHost = a.isManager ? 1 : 0;
    const bHost = b.isManager ? 1 : 0;
    if (aHost !== bHost) return bHost - aHost;
    if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }} data-testid="participant-list">
      <div className="rl-plist__head">
        <span>Người tham gia ({rows.length})</span>
        <Button type="button" variant="ghost" size="icon" className="rl-icon-btn" onClick={onClose} aria-label="Đóng danh sách người tham gia">
          <X size={18} aria-hidden="true" />
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <ul style={{ flex: 1, overflowY: "auto", margin: 0, padding: "0.25rem 0", listStyle: "none" }}>
        {rows.map((p) => (
          <li key={p.identity} className="rl-plist__row">
            <span className={`rl-avatar ${avatarColorClass(p.identity)}`} data-size="sm" style={{ ["--rl-avatar" as string]: "2rem" }} aria-hidden="true">
              {getInitials(p.name)}
            </span>
            <span className="rl-plist__name" title={p.name}>
              {p.name}
              {p.isLocal && <span style={{ marginLeft: 6, fontSize: "0.6875rem", opacity: 0.7 }}>(Bạn)</span>}
            </span>
            {p.isManager && <span className="rl-chip">Giáo viên</span>}
            <span
              className="rl-card__mic"
              data-muted={!p.isMicEnabled}
              role="img"
              aria-label={p.isMicEnabled ? "Mic đang bật" : "Mic đang tắt"}
            >
              {p.isMicEnabled ? <Mic size={14} /> : <MicOff size={14} />}
            </span>
            {canModerate && sessionId && !p.isLocal && !p.isManager && (
              <>
                <Button type="button" variant="ghost" size="icon" disabled={pending || !p.isMicEnabled} aria-label={`Tắt micro của ${p.name}`} onClick={() => void mute(p.identity, "microphone")}>
                  <MicOff size={16} aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="icon" disabled={pending || !p.isCameraEnabled} aria-label={`Tắt camera của ${p.name}`} onClick={() => void mute(p.identity, "camera")}>
                  <VideoOff size={16} aria-hidden="true" />
                </Button>
                <KickParticipantButton name={p.name} disabled={pending} onConfirm={() => void kick(p.identity, p.name)} />
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
