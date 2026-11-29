"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RecordingList } from "@/components/meet/recording-list";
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

const sidebarButtonStyle = {
  border: "none",
  borderRadius: "10px",
  width: "34px",
  height: "34px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
} as const;

/** Nút ghi hình (chỉ host) — thay state giả trước đây bằng start/stop thật của contract C3. */
function RecordButton({ sessionId, onOpenList }: { sessionId: string; onOpenList: () => void }) {
  const { state, error, toggle } = useRecordingControl(sessionId);
  const recording = state === "active" || state === "stopping";
  const busy = state === "starting" || state === "stopping";
  const status = error ?? STATUS_TEXT[state];

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        title={BUTTON_TITLE[state]}
        aria-label={BUTTON_TITLE[state]}
        aria-pressed={recording}
        data-state={state}
        className={`rc-sidebar-btn ${recording ? "active" : ""}`}
        style={{
          ...sidebarButtonStyle,
          background: recording ? "rgba(255,60,60,0.2)" : "transparent",
          color: recording ? "#ff4040" : "#fff",
          cursor: busy ? "progress" : "pointer",
          opacity: busy ? 0.7 : 1,
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill={recording ? "#ff4040" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          {recording ? <rect x="9" y="9" width="6" height="6" rx="1" fill="#fff" stroke="none" /> : <circle cx="12" cy="12" r="4" fill="currentColor" />}
        </svg>
      </button>
      {status && (
        <div
          role={error ? "alert" : "status"}
          style={{
            position: "absolute",
            right: "44px",
            top: "50%",
            transform: "translateY(-50%)",
            whiteSpace: "nowrap",
            maxWidth: "280px",
            background: error ? "rgba(127,29,29,0.95)" : "rgba(20,20,20,0.92)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "10px",
            padding: "6px 10px",
            color: "#fff",
            fontSize: "12px",
            display: "flex",
            gap: "8px",
            alignItems: "center",
          }}
        >
          <span style={{ whiteSpace: "normal" }}>{status}</span>
          {state === "idle" && !error ? null : (
            <button type="button" onClick={onOpenList} style={{ background: "none", border: "none", color: "#93c5fd", cursor: "pointer", fontSize: "12px" }}>
              Bản ghi
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])';

/**
 * Panel "Bản ghi buổi học" (review #156): là hộp thoại thật — bắt focus (Tab vòng trong panel), Esc đóng, đóng thì trả
 * focus về nút mở. Không dùng `@/components/ui/dialog` vì lớp phủ của nó z-50 nằm dưới các lớp z-200/300 của phòng live;
 * render qua portal vào <body> vì thanh công cụ có backdrop-filter (phần tử `fixed` bên trong sẽ bị định vị theo thanh).
 */
function RecordingsPanel({
  open,
  onClose,
  returnFocusTo,
  children,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: React.RefObject<HTMLElement>;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const trigger = returnFocusTo.current;
    panel?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (trigger?.isConnected) trigger.focus();
    };
  }, [open, onClose, returnFocusTo]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recordings-panel-title"
      className="dark fixed bottom-24 right-20 z-[400] max-h-[70vh] w-[min(420px,calc(100vw-6rem))] overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900/95 p-4 text-gray-100 shadow-2xl backdrop-blur"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 id="recordings-panel-title" className="text-sm font-semibold">
          Bản ghi buổi học
        </h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className="text-gray-400 hover:text-white">
          ✕
        </button>
      </div>
      {children}
    </div>,
    document.body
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
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Bản ghi buổi học"
        aria-label="Bản ghi buổi học"
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`rc-sidebar-btn ${open ? "active" : ""}`}
        style={{ ...sidebarButtonStyle, background: "transparent", color: "#fff" }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="15" height="14" rx="2" />
          <path d="m17 10 5-3v10l-5-3z" />
        </svg>
      </button>
      <RecordingsPanel open={open} onClose={close} returnFocusTo={triggerRef}>
        <RecordingList query={list} />
      </RecordingsPanel>
    </>
  );
}