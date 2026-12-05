'use client';

import { useEffect } from 'react';
import { useLocalParticipant, useRoomContext } from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';
import { parseAiNotes } from '@/lib/room-ai-notes';

export interface LocalMicState {
  /** The LiveKit microphone MediaStreamTrack, or null while no mic is published. */
  track: MediaStreamTrack | null;
  muted: boolean;
}

/**
 * Lifts study-assist inputs out of the LiveKit room context: the local microphone track + mute state
 * (for the browser fallback note-taker) and the room-wide `ai_notes` flag (server note-taker on/off).
 */
export function StudyRoomReporter({
  onLocalMicChange,
  onAiNotesChange,
}: {
  onLocalMicChange?: (mic: LocalMicState) => void;
  onAiNotesChange?: (on: boolean) => void;
}) {
  const { microphoneTrack, isMicrophoneEnabled } = useLocalParticipant();
  const room = useRoomContext();
  const track = microphoneTrack?.track?.mediaStreamTrack ?? null;
  const muted = !isMicrophoneEnabled || Boolean(microphoneTrack?.isMuted);

  useEffect(() => {
    onLocalMicChange?.({ track, muted });
  }, [track, muted, onLocalMicChange]);

  // The backend writes `ai_notes` into the room metadata when the teacher flips the switch.
  useEffect(() => {
    const emit = (metadata?: string) => onAiNotesChange?.(parseAiNotes(metadata ?? room.metadata));
    emit(room.metadata);
    room.on(RoomEvent.RoomMetadataChanged, emit);
    room.on(RoomEvent.Connected, emit);
    return () => {
      room.off(RoomEvent.RoomMetadataChanged, emit);
      room.off(RoomEvent.Connected, emit);
    };
  }, [room, onAiNotesChange]);

  return null;
}
