"use client";

import { sanitizeHtml } from "@/lib/sanitize-html";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { TiptapEditor } from "@/components/editor";
import { cn } from "@/lib/utils";
import { formatVnDateTime } from "@/lib/vn-datetime";

export interface Note {
  id: string;
  content: string;
  timestamp?: number; // video timestamp in seconds
  createdAt: string;
}

interface LessonNotesProps {
  lessonId: string;
  notes: Note[];
  currentVideoTime?: number;
  onAddNote: (note: Omit<Note, "id" | "createdAt">) => void;
  onDeleteNote: (noteId: string) => void;
  onSeekToTimestamp?: (timestamp: number) => void;
  className?: string;
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function LessonNotes({
  notes,
  currentVideoTime = 0,
  onAddNote,
  onDeleteNote,
  onSeekToTimestamp,
  className,
}: LessonNotesProps) {
  const [newNote, setNewNote] = useState("");
  const [includeTimestamp, setIncludeTimestamp] = useState(true);

  const handleAddNote = () => {
    if (!newNote.trim()) return;

    onAddNote({
      content: newNote.trim(),
      timestamp: includeTimestamp ? currentVideoTime : undefined,
    });
    setNewNote("");
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Add note input */}
      <div className="space-y-2">
        <TiptapEditor
          value={newNote}
          onChange={setNewNote}
          placeholder="Thêm ghi chú..."
          minHeight={100}
        />
        <div className="flex items-center justify-between">
          {/* Timestamp toggle */}
          <div className="flex items-center gap-2">
            <Checkbox
              id="lesson-note-include-timestamp"
              checked={includeTimestamp}
              onCheckedChange={(checked) => setIncludeTimestamp(checked === true)}
            />
            <Label htmlFor="lesson-note-include-timestamp" className="cursor-pointer text-sm font-normal text-muted-foreground">
              Gắn thời gian video ({formatTimestamp(currentVideoTime)})
            </Label>
          </div>
          <Button size="sm" onClick={handleAddNote} disabled={!newNote.trim()}>
            Lưu
          </Button>
        </div>
      </div>

      {/* Notes list */}
      <div className="space-y-3">
        {notes.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-8">
            Chưa có ghi chú nào. Hãy bắt đầu ghi chú ngay!
          </p>
        ) : (
          notes.map((note) => (
            <Card key={note.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  {note.timestamp !== undefined && (
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => onSeekToTimestamp?.(note.timestamp!)}
                      className="mb-1 h-auto p-0 text-xs font-normal"
                    >
                      {formatTimestamp(note.timestamp)}
                    </Button>
                  )}
                  <div
                    className="text-sm prose prose-sm max-w-none break-words"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(note.content) }}
                  />
                  <p className="text-xs text-muted-foreground mt-2 whitespace-nowrap">
                    {formatVnDateTime(note.createdAt)}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 flex-shrink-0"
                  onClick={() => onDeleteNote(note.id)}
                  aria-label="Xoá ghi chú"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
