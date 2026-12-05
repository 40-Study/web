"use client";

import { Badge } from "@/components/ui/badge";

/** Visible whenever the lesson is being transcribed (server note-taker or the teacher's browser mic). */
export function AiNotesBadge() {
  return (
    <Badge
      role="status"
      className="pointer-events-none gap-2 border border-white/15 bg-black/70 px-3 py-1 text-white shadow-lg backdrop-blur dark:bg-black/70 dark:text-white"
    >
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-red-500" />
      </span>
      AI đang ghi chép buổi học
    </Badge>
  );
}
