"use client";

import { useCallback, useRef, useState } from "react";
import { RecordingList } from "@/components/meet/recording-list";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { RecordingUiState } from "./recording-state";
import { useLivestreamRecordings, useRecordingControl } from "./use-livestream-recording";

const BUTTON_TITLE: Record<RecordingUiState, string> = {
  idle: "Bắt đầu ghi hình",
  starting: "Đang bắt đầu ghi…",
  active: "Dừng ghi hình",
  stopping: "Đang dừng và lưu bản ghi…",
  failed: "Ghi hình lỗi, bấm để ghi lại",
};

const STATUS_TEXT: Partial<Record<RecordingUiState, string>> = {
  starting: "Đang bắt đầu ghi…",
  active: "Đang ghi hình",
  stopping: "Đang lưu bản ghi…",
  failed: "Bản ghi gần nhất bị lỗi.",
};

/** Nhãn ngắn hiện ngay dưới biểu tượng của nút ghi hình theo trạng thái. */
const BUTTON_LABEL: Record<RecordingUiState, string> = {
  idle: "Ghi hình",
  starting: "Đang bắt đầu",
  active: "Dừng ghi",
  stopping: "Đang lưu",
  failed: "Ghi lại",
};

const UNAVAILABLE_TITLE = "Máy chủ chưa bật ghi hình trong phòng. Liên hệ quản trị viên để bật.";

/** Nút ghi hình (chỉ host) — thay state giả trước đây bằng start/stop thật của contract C3. */
function RecordButton({ sessionId, onOpenList }: { sessionId: string; onOpenList: () => void }) {
  const { state, error, toggle, unavailable } = useRecordingControl(sessionId);
  const recording = state === "active" || state === "stopping";
  const busy = state === "starting" || state === "stopping";
  const status = error ?? STATUS_TEXT[state];
  const title = unavailable ? UNAVAILABLE_TITLE : BUTTON_TITLE[state];

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        onClick={toggle}
        disabled={busy || unavailable}
        title={title}
        aria-label={title}
        aria-pressed={recording}
        data-state={unavailable ? "unavailable" : state}
        className="rl-tool h-auto"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill={recording ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          {recording ? <rect x="9" y="9" width="6" height="6" rx="1" fill="#fff" stroke="none" /> : <circle cx="12" cy="12" r="4" fill="currentColor" />}
        </svg>
        <span className="rl-tool__label">{unavailable ? "Chưa bật" : BUTTON_LABEL[state]}</span>
      </Button>
      {status && (
        <div role={error ? "alert" : "status"} className="rl-rail__status" data-error={error ? "true" : undefined}>
          <span>{status}</span>
          {state === "idle" && !error ? null : (
            <Button type="button" variant="link" onClick={onOpenList} className="rl-rail__status-link h-auto">
              Bản ghi
            </Button>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Panel "Bản ghi buổi học" (review #156): hộp thoại thật của shadcn (Dialog) — bắt focus, Esc đóng, đóng thì trả focus về
 * nút mở. Dialog render qua portal vào <body> nên mang class `dark` (phòng học luôn là giao diện tối); các lớp z-index của Dialog (1100)
 * và menu/select (1200) cao hơn mọi bảng nổi của phòng (tối đa ~1000).
 */
function RecordingsPanel({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="dark max-h-[85vh] max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900 text-gray-100">
        <DialogHeader>
          <DialogTitle className="text-sm font-semibold">Bản ghi buổi học</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Nút ghi hình (người điều khiển) + nút mở danh sách bản ghi (mọi người trong phòng) + panel xem lại.
 * Danh sách chỉ tải khi panel mở; người xem thường poll thưa (RECORDING_VIEWER_POLL_MS), người điều khiển poll dày
 * qua useRecordingControl.
 */
export function RecordingControls({ sessionId, canManage }: { sessionId: string; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const list = useLivestreamRecordings(sessionId, { enabled: open });
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      {canManage && <RecordButton sessionId={sessionId} onOpenList={() => setOpen(true)} />}
      {/* ui-primitives-ignore: aria-haspopup="dialog" đúng nghĩa trên nút mở RecordingsPanel (Dialog) */}
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        onClick={() => setOpen((v) => !v)}
        title="Bản ghi buổi học"
        aria-label="Bản ghi buổi học"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="rl-tool h-auto"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="15" height="14" rx="2" />
          <path d="m17 10 5-3v10l-5-3z" />
        </svg>
        <span className="rl-tool__label">Bản ghi</span>
      </Button>
      <RecordingsPanel open={open} onClose={close}>
        <RecordingList query={list} />
      </RecordingsPanel>
    </>
  );
}