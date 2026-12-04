"use client";

import { useLocalParticipant, useParticipants } from "@livekit/components-react";
import { Loader2, Mic, MicOff, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getInitials } from "@/lib/initials";
import { useLiveModeration } from "./live-moderation-context";
import { avatarColorClass } from "./room-layout-rules";

interface Row {
  identity: string;
  name: string;
  isLocal: boolean;
  isMicEnabled: boolean;
}

/** Danh sách người tham gia trong ngăn bên: giáo viên trước, rồi chính mình, còn lại theo bảng chữ cái. */
export function RoomParticipantList({ onClose, hostId }: { onClose: () => void; hostId?: string }) {
  const participants = useParticipants();
  const { localParticipant } = useLocalParticipant();
  // Chỉ giáo viên có provider kiểm duyệt (RoomClient): tắt mic người khác đang bật mic, trừ chính mình và host.
  const moderation = useLiveModeration();
  const [muting, setMuting] = useState<string | null>(null);
  const [muteError, setMuteError] = useState<string | null>(null);

  const handleMute = async (row: Row) => {
    if (!moderation) return;
    setMuting(row.identity);
    setMuteError(null);
    try {
      await moderation.muteParticipant(row.identity);
    } catch {
      setMuteError(`Không tắt được mic của ${row.name}. Thử lại sau.`);
    } finally {
      setMuting(null);
    }
  };

  const rows: Row[] = [
    {
      identity: localParticipant.identity,
      name: localParticipant.name || localParticipant.identity || "Bạn",
      isLocal: true,
      isMicEnabled: localParticipant.isMicrophoneEnabled,
    },
    ...participants
      .filter((p) => p.identity !== localParticipant.identity)
      .map((p) => ({ identity: p.identity, name: p.name || p.identity, isLocal: false, isMicEnabled: p.isMicrophoneEnabled })),
  ];

  rows.sort((a, b) => {
    const aHost = a.identity === hostId ? 1 : 0;
    const bHost = b.identity === hostId ? 1 : 0;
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
      {muteError && (
        <div className="rl-notice" role="alert">
          {muteError}
        </div>
      )}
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
            {p.identity === hostId && <span className="rl-chip">Giáo viên</span>}
            <span
              className="rl-card__mic"
              data-muted={!p.isMicEnabled && p.identity === hostId}
              role="img"
              aria-label={p.isMicEnabled ? "Mic đang bật" : "Mic đang tắt"}
            >
              {p.isMicEnabled ? <Mic size={14} /> : <MicOff size={14} />}
            </span>
            {moderation && !p.isLocal && p.identity !== hostId && p.isMicEnabled && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rl-icon-btn"
                onClick={() => void handleMute(p)}
                disabled={muting === p.identity}
                aria-label={`Tắt mic của ${p.name}`}
                title={`Tắt mic của ${p.name}`}
              >
                {muting === p.identity ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <MicOff size={16} aria-hidden="true" />
                )}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
