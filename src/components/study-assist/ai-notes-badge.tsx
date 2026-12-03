"use client";

/** Visible whenever the lesson is being transcribed (server note-taker or the teacher's browser mic). */
export function AiNotesBadge() {
  return (
    <div
      role="status"
      className="pointer-events-none inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-xs font-medium text-white shadow-lg backdrop-blur"
    >
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-red-500" />
      </span>
      AI đang ghi chép buổi học
    </div>
  );
}
