'use client';

import { useEffect } from 'react';
import { useLocalParticipant, useRoomInfo } from '@livekit/components-react';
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
  const { metadata } = useRoomInfo();
  const track = microphoneTrack?.track?.mediaStreamTrack ?? null;
  const muted = !isMicrophoneEnabled || Boolean(microphoneTrack?.isMuted);

  useEffect(() => {
    onLocalMicChange?.({ track, muted });
  }, [track, muted, onLocalMicChange]);

  const aiNotes = parseAiNotes(metadata);
  useEffect(() => {
    onAiNotesChange?.(aiNotes);
  }, [aiNotes, onAiNotesChange]);

  return null;
}
