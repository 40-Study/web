'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, memo, useCallback, useState } from 'react';
import { api, MeetApiError } from '@/lib/meet/api';
import { Button } from '@/components/ui/button';
import {
  ONLY_IMAGES_MESSAGE,
  isRemoteUrl,
  resolveBoardFilesForExcalidraw,
  syncBoardFiles,
  trustSnapshotImageOrigins,
  untrustedBoardFileIds,
  type BoardFiles,
} from './whiteboard-image-files';
import { CursorManager, CursorData, ViewportState } from '@/lib/meet/realtime-cursors';
import '@excalidraw/excalidraw/index.css';

const Excalidraw = dynamic(
  async () => (await import('@excalidraw/excalidraw')).Excalidraw,
  { ssr: false, loading: () => <div role="status" className="flex h-full min-h-32 w-full items-center justify-center bg-slate-950 text-sm text-slate-300">Đang tải bảng vẽ…</div> }
);

interface WhiteboardTabProps {
  sessionId: string;
  remoteWhiteboardEvent?: any;
  isHost?: boolean;
  whiteboardShared?: boolean;
  whiteboardPublished?: boolean;
  onClose: () => void;
  onBroadcast?: (event: any) => void;
  currentUserName?: string;
  currentUserId?: string;
  /**
   * Host bấm khoá/mở khoá bảng (C1, review vòng 2 web PR #18) — thay vì tự
   * lật `isPublished` cục bộ rồi broadcast (chỉ tới máy KHÁC vì LiveKit không
   * echo gói tự gửi), giao cho `RoomClient` gọi REST lock-whiteboard trước,
   * chỉ cập nhật state khi request thành công, rồi mới broadcast. Tham số là
   * giá trị "locked" MỚI mong muốn (true = khoá).
   */
  onToggleLock?: (locked: boolean) => void;
}

function WhiteboardTabInner({
  sessionId,
  remoteWhiteboardEvent,
  isHost = false,
  whiteboardShared: initialShared = false,
  whiteboardPublished: initialPublished = false,
  onClose,
  onBroadcast,
  onToggleLock,
  currentUserId = '',
  currentUserName = 'User',
}: WhiteboardTabProps) {
  const excalidrawRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<CursorManager | null>(null);
  const lastBroadcastRef = useRef('[]');
  const loadedRef = useRef(false);
  const loadReadyRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [snapshotReady, setSnapshotReady] = useState(false);
  const isRemoteRef = useRef(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  const [isShared, setIsShared] = useState(initialShared);
  const [isPublished, setIsPublished] = useState(initialPublished);
  const canEdit = isHost || isPublished;
  // Lỗi khi lưu snapshot lên backend (issue #58 review vòng 2, §7.4) — trước
  // đây `.catch(() => {})` nuốt trọn 403, học sinh mất bảng mà không biết vì
  // sao.
  const [saveError, setSaveError] = useState<string | null>(null);
  // Thông báo nhẹ (không phải lỗi lưu): file không phải ảnh bị từ chối.
  const [notice, setNotice] = useState<string | null>(null);
  // Ảnh của bảng đã có URL máy chủ (từ snapshot, từ người khác, hoặc do mình upload). Snapshot chỉ lưu URL, không lưu base64.
  const syncedFilesRef = useRef<BoardFiles>({});

  // Ref to track latest isPublished for cursor callback
  const isPublishedRef = useRef(isPublished);
  useEffect(() => {
    isPublishedRef.current = isPublished;
  }, [isPublished]);
  // Bảng còn mở không: lần upload ảnh chạy lâu hơn việc đóng bảng thì không được broadcast/lưu nữa.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  // Số thứ tự lần broadcastChanges: lần cũ chạy xong sau lần mới là bản cũ, không được ghi đè snapshot/broadcast.
  const broadcastSeqRef = useRef(0);

  // ===== CURSOR MANAGER =====
  useEffect(() => {
    if (!containerRef.current || !currentUserId) return;

    const manager = new CursorManager();
    manager.init({
      container: containerRef.current,
      userId: currentUserId,
      userName: currentUserName,
      onSend: (data: CursorData) => {
        // Only send cursor if can edit (host always, student when published)
        if (!isHost && !isPublishedRef.current) return;
        onBroadcast?.({
          type: 'cursor',
          payload: JSON.stringify(data),
        });
      },
    });
    cursorRef.current = manager;

    return () => {
      manager.destroy();
      cursorRef.current = null;
    };
  }, [currentUserId, currentUserName, onBroadcast, isHost]);

  // ===== SAVE SNAPSHOT =====
  const persistSnapshot = useCallback((elements: readonly any[]) => {
    api.post(`/whiteboard/${sessionId}/snapshot`, { elements, files: syncedFilesRef.current }).then(
      () => setSaveError(null),
      (err) => {
        if (err instanceof MeetApiError && err.status === 403) {
          setSaveError(
            err.forbiddenCode === 'WHITEBOARD_LOCKED'
              ? 'Giáo viên đã khoá bảng vẽ. Thay đổi của bạn không được lưu.'
              : 'Bạn không thuộc phiên này nên bảng vẽ không được lưu.'
          );
          // Khoá lại UI vẽ ngay — đừng đợi sự kiện LiveKit "unpublish" tới
          // (có thể chưa gửi hoặc bị mất gói).
          if (err.forbiddenCode === 'WHITEBOARD_LOCKED') setIsPublished(false);
        }
      }
    );
  }, [sessionId]);

  // ===== BROADCAST CHANGES =====
  const broadcastChanges = useCallback(async (elements: readonly any[], files?: Record<string, any>) => {
    if (!loadedRef.current || isRemoteRef.current) return;
    if (!isHost && !isPublished) return;

    const serialized = JSON.stringify(elements);
    if (serialized === lastBroadcastRef.current) return;
    lastBroadcastRef.current = serialized;
    const seq = ++broadcastSeqRef.current;

    // Ảnh mới chèn: upload trước, rồi gửi URL (không gửi base64) kèm phần tử ảnh để người khác thấy đúng ảnh.
    const { synced, uploaded, failed } = await syncBoardFiles(files, syncedFilesRef.current);
    // Trong lúc upload bảng có thể đã đóng/khoá, hoặc có lần onChange mới hơn (nó sẽ tự broadcast/lưu bản mới nhất).
    if (!mountedRef.current || !loadedRef.current || (!isHost && !isPublishedRef.current)) return;
    // Ảnh upload dở do lần mới dùng chung promise (uploadImageToServer) nên lần mới vẫn gửi đủ ảnh.
    if (seq !== broadcastSeqRef.current) return;
    syncedFilesRef.current = synced;
    // Dùng notice (không phải saveError) vì lần lưu snapshot ngay sau đó thành công sẽ xoá saveError.
    if (failed > 0) setNotice('Không tải được ảnh lên máy chủ nên người khác chưa thấy ảnh. Hãy thử chèn lại.');

    // Broadcast via LiveKit
    if (Object.keys(uploaded).length > 0) {
      onBroadcast?.({
        type: 'whiteboard_event',
        action: 'files',
        payload: JSON.stringify({ files: uploaded }),
        senderId: currentUserId,
      });
    }
    onBroadcast?.({
      type: 'whiteboard_event',
      action: 'update',
      payload: serialized,
      senderId: currentUserId,
    });

    persistSnapshot(elements);
  }, [onBroadcast, isHost, isPublished, currentUserId, persistSnapshot]);

  // ===== EXCALIDRAW ONCHANGE =====
  const handleChange = useCallback((elements: readonly any[], appState: any, files?: Record<string, any>) => {
    // Update cursor manager with viewport state for correct coordinate conversion
    if (appState && cursorRef.current) {
      const viewport: ViewportState = {
        zoom: appState.zoom?.value ?? 1,
        scrollX: appState.scrollX ?? 0,
        scrollY: appState.scrollY ?? 0,
      };
      cursorRef.current.updateViewport(viewport);
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    const serialized = JSON.stringify(elements);
    if (isRemoteRef.current) { lastBroadcastRef.current = serialized; return; }
    if (!loadedRef.current || serialized === lastBroadcastRef.current) return;
    debounceRef.current = setTimeout(() => void broadcastChanges(elements, files), 100);
  }, [broadcastChanges]);

  useEffect(() => {
    if (!canEdit && debounceRef.current) clearTimeout(debounceRef.current);
  }, [canEdit]);

  // Load before enabling edits. Initial Excalidraw onChange must never overwrite a saved board.
  useEffect(() => {
    if (!editorReady) return;
    let cancelled = false;
    loadedRef.current = false;
    setSnapshotReady(false);
    const load = async () => {
      try {
        const res = await api.get(`/whiteboard/${sessionId}/snapshot`);
        if (cancelled || !excalidrawRef.current) return;
        const snapshot = (res as { data?: { elements?: unknown[]; files?: BoardFiles }; elements?: unknown[]; files?: BoardFiles });
        const body = snapshot.data ?? snapshot;
        const elements = body.elements ?? [];
        const savedFiles = body.files ?? {};
        isRemoteRef.current = true;
        lastBroadcastRef.current = JSON.stringify(elements);
        syncedFilesRef.current = { ...savedFiles };
        trustSnapshotImageOrigins(savedFiles);
        excalidrawRef.current.updateScene({ elements });
        if (Object.keys(savedFiles).length > 0) {
          void resolveBoardFilesForExcalidraw(savedFiles).then((list) => {
            if (!cancelled && list.length > 0) excalidrawRef.current?.addFiles(list);
          });
        }
        loadReadyRef.current = setTimeout(() => {
          if (cancelled) return;
          isRemoteRef.current = false;
          loadedRef.current = true;
          setSnapshotReady(true);
        }, 50);
      } catch {
        if (!cancelled) setSaveError('Không tải được bảng vẽ. Hãy đóng và mở lại bảng để thử lại.');
      }
    };
    void load();
    return () => {
      cancelled = true;
      loadedRef.current = false;
      if (loadReadyRef.current) clearTimeout(loadReadyRef.current);
      if (remoteResetRef.current) clearTimeout(remoteResetRef.current);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [sessionId, editorReady]);

  // Ảnh của người khác nằm ngoài origin upload đã biết: đọc lại snapshot (người gửi lưu ngay sau khi gửi, nên thử vài lần).
  const addFilesFromSnapshot = useCallback(async (fileIds: string[]) => {
    for (let attempt = 0; attempt < 3 && mountedRef.current; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 800));
      try {
        const res = await api.get(`/whiteboard/${sessionId}/snapshot`);
        const snapshot = res as { data?: { files?: BoardFiles }; files?: BoardFiles };
        const saved = (snapshot.data ?? snapshot).files ?? {};
        trustSnapshotImageOrigins(saved);
        const wanted = Object.fromEntries(fileIds.filter((id) => saved[id]).map((id) => [id, saved[id]])) as BoardFiles;
        if (Object.keys(wanted).length === 0) continue;
        syncedFilesRef.current = { ...syncedFilesRef.current, ...wanted };
        const list = await resolveBoardFilesForExcalidraw(wanted);
        if (mountedRef.current && list.length > 0) excalidrawRef.current?.addFiles(list);
        return;
      } catch {
        // thử lại ở vòng sau; hết lượt thì thôi (người xem tải lại bảng sẽ thấy ảnh từ snapshot)
      }
    }
  }, [sessionId]);

  // ===== HANDLE REMOTE EVENTS =====
  useEffect(() => {
    if (!remoteWhiteboardEvent) return;

    const { type, action, payload, senderId } = remoteWhiteboardEvent;

    // Cursor events
    if (type === 'cursor' && payload) {
      try {
        const data: CursorData = JSON.parse(payload);
        cursorRef.current?.receive(data);
      } catch {}
      return;
    }

    // Skip own events
    if (senderId === currentUserId) return;

    // Ảnh mới do người khác chèn: nhận URL, tải về rồi thêm vào bảng (phần tử ảnh đến qua sự kiện 'update').
    if (type === 'whiteboard_event' && action === 'files' && payload) {
      try {
        const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
        const incoming = (data.files && typeof data.files === 'object' ? data.files : {}) as BoardFiles;
        // URL ngoài origin upload không được tải/lưu theo lời người gửi: lấy lại từ snapshot (backend đã kiểm URL).
        const untrusted = new Set(untrustedBoardFileIds(incoming));
        const accepted = Object.fromEntries(
          Object.entries(incoming).filter(([id, f]) => !untrusted.has(id) && isRemoteUrl(f?.dataURL)),
        ) as BoardFiles;
        syncedFilesRef.current = { ...syncedFilesRef.current, ...accepted };
        void resolveBoardFilesForExcalidraw(accepted).then((list) => {
          if (list.length > 0) excalidrawRef.current?.addFiles(list);
        });
        if (untrusted.size > 0) void addFilesFromSnapshot([...untrusted]);
      } catch {}
      return;
    }

    // Whiteboard updates - MERGE
    if (type === 'whiteboard_event' && action === 'update' && payload) {
      try {
        const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
        const remoteElements = data.elements || (Array.isArray(data) ? data : null);

        if (remoteElements && excalidrawRef.current) {
          isRemoteRef.current = true;

          const localElements = excalidrawRef.current.getSceneElements() || [];
          const localMap = new Map(localElements.map((el: any) => [el.id, el]));

          remoteElements.forEach((remote: any) => {
            const local = localMap.get(remote.id) as any;
            if (!local || (remote.version || 0) >= (local?.version || 0)) {
              localMap.set(remote.id, remote);
            }
          });

          if (debounceRef.current) clearTimeout(debounceRef.current);
          const merged = Array.from(localMap.values());
          lastBroadcastRef.current = JSON.stringify(merged);
          excalidrawRef.current.updateScene({ elements: merged });
          if (remoteResetRef.current) clearTimeout(remoteResetRef.current);
          remoteResetRef.current = setTimeout(() => { isRemoteRef.current = false; }, 50);
        }
      } catch {}
    }

    // Control events
    if (type === 'whiteboard_control') {
      if (action === 'share') setIsShared(true);
      if (action === 'unshare') setIsShared(false);
      if (action === 'publish') setIsPublished(true);
      if (action === 'unpublish') setIsPublished(false);
    }
  }, [remoteWhiteboardEvent, currentUserId, addFilesFromSnapshot]);

  // Sync props
  useEffect(() => {
    setIsShared(initialShared);
  }, [initialShared]);

  useEffect(() => {
    setIsPublished(initialPublished);
  }, [initialPublished]);

  // Chỉ hỗ trợ ảnh: chặn thả/dán file khác (Word, PDF, .excalidraw...) và báo rõ lý do thay vì im lặng không làm gì.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const rejectNonImages = (e: Event) => {
      const transfer = 'clipboardData' in e ? (e as ClipboardEvent).clipboardData : (e as DragEvent).dataTransfer;
      const files = Array.from(transfer?.files ?? []);
      if (files.length === 0 || files.every((f) => f.type.startsWith('image/'))) return;
      e.preventDefault();
      e.stopPropagation();
      setNotice(ONLY_IMAGES_MESSAGE);
    };
    container.addEventListener('drop', rejectNonImages, true);
    container.addEventListener('paste', rejectNonImages, true);
    return () => {
      container.removeEventListener('drop', rejectNonImages, true);
      container.removeEventListener('paste', rejectNonImages, true);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  // ===== TOGGLE SHARE (visibility for students) =====
  const handleShare = () => {
    const newState = !isShared;
    setIsShared(newState);
    onBroadcast?.({
      type: 'whiteboard_control',
      action: newState ? 'share' : 'unshare',
      senderId: currentUserId,
    });
  };

  // ===== TOGGLE PUBLISH (edit permission) =====
  // C1 (review vòng 2 web PR #18): không tự lật `isPublished` + broadcast ở
  // đây nữa — RoomClient gọi REST lock-whiteboard/unlock-whiteboard trước
  // (qua `onToggleLock`), chỉ khi thành công mới cập nhật `whiteboardPublished`
  // (đẩy xuống lại qua prop `initialPublished`) rồi mới broadcast. Đang
  // published (isPublished=true, có thể vẽ) => bấm nghĩa là khoá (locked=true).
  const handlePublish = () => {
    onToggleLock?.(isPublished);
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#121212', borderRadius: '12px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        background: '#1a1a1a',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
        padding: '0.5rem 0.75rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19l7-7 3 3-7 7-3-3z"/>
            <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>
          </svg>
          <span style={{ fontSize: '0.8rem', color: '#fff', fontWeight: 500 }}>Bảng vẽ</span>
          <span style={{
            fontSize: '0.6rem',
            padding: '0.15rem 0.4rem',
            borderRadius: '4px',
            background: isHost ? 'rgba(167,139,250,0.15)' : canEdit ? 'rgba(74,222,128,0.15)' : 'rgba(248,113,113,0.15)',
            color: isHost ? '#a78bfa' : canEdit ? '#4ade80' : '#f87171',
            fontWeight: 500,
          }}>
            {isHost ? 'Host' : canEdit ? 'Có thể vẽ' : 'Bảng đang khoá'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
          {isHost && (
            <>
              {/* Share button - eye icon */}
              <Button variant="ghost" className="h-auto whitespace-normal text-[length:inherit]"
                type="button"
                onClick={handleShare}
                title={isShared ? 'Ẩn với học sinh' : 'Chia sẻ với học sinh'}
                aria-label={isShared ? 'Ẩn bảng với học sinh' : 'Chia sẻ bảng với học sinh'}
                aria-pressed={isShared}
                style={{
                  minWidth: '40px',
                  minHeight: '40px',
                  background: isShared ? 'rgba(59,130,246,0.15)' : 'transparent',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.35rem',
                  color: isShared ? '#3b82f6' : 'rgba(255,255,255,0.4)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  {isShared ? (
                    <>
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                      <circle cx="12" cy="12" r="3"/>
                    </>
                  ) : (
                    <>
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                      <path d="M1 1l22 22"/>
                    </>
                  )}
                </svg>
              </Button>
              {/* Khoá/mở bảng: nút có chữ (trước đây chỉ icon 16px, GV khó thấy). Nhãn là HÀNH ĐỘNG
                  sẽ làm: bảng đang mở → "Khoá bảng", bảng đang khoá → "Mở bảng". */}
              <Button variant="ghost" className="h-auto whitespace-nowrap text-[length:inherit]"
                type="button"
                onClick={handlePublish}
                title={isPublished ? 'Khoá bảng: học sinh chỉ xem, không vẽ được' : 'Mở bảng: cho học sinh vẽ'}
                style={{
                  minHeight: '40px',
                  background: isPublished ? 'rgba(255,255,255,0.08)' : 'rgba(248,113,113,0.18)',
                  border: `1px solid ${isPublished ? 'rgba(255,255,255,0.18)' : 'rgba(248,113,113,0.45)'}`,
                  borderRadius: '6px',
                  padding: '0.35rem 0.6rem',
                  color: isPublished ? '#fff' : '#fca5a5',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}
              >
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  {isPublished ? <path d="M7 11V7a5 5 0 0 1 10 0v4"/> : <path d="M7 11V7a5 5 0 0 1 9.9-1"/>}
                </svg>
                {isPublished ? 'Khoá bảng' : 'Mở bảng'}
              </Button>
            </>
          )}
          <Button variant="ghost" className="h-auto whitespace-normal text-[length:inherit]"
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng vẽ"
            title="Đóng bảng vẽ"
            style={{
              minWidth: '40px',
              minHeight: '40px',
              background: 'transparent',
              border: 'none',
              color: 'rgba(255,255,255,0.4)',
              cursor: 'pointer',
              padding: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </Button>
        </div>
      </div>

      {saveError && (
        <div style={{
          background: 'rgba(248,113,113,0.12)',
          borderBottom: '1px solid rgba(248,113,113,0.25)',
          padding: '0.4rem 0.75rem',
          fontSize: '0.7rem',
          color: '#f87171',
          fontWeight: 500,
        }}>
          {saveError}
        </div>
      )}

      {notice && (
        <div role="status" style={{
          background: 'rgba(251,191,36,0.12)',
          borderBottom: '1px solid rgba(251,191,36,0.25)',
          padding: '0.4rem 0.75rem',
          fontSize: '0.7rem',
          color: '#fbbf24',
          fontWeight: 500,
        }}>
          {notice}
        </div>
      )}

      {/* Canvas - rely on Excalidraw's built-in dark theme */}
      <div ref={containerRef} style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        <Excalidraw
          excalidrawAPI={(api) => {
            excalidrawRef.current = api;
            setEditorReady(true);
          }}
          onChange={handleChange}
          // Menu gốc "Mở"/"Lưu" của Excalidraw chỉ đọc/ghi file .excalidraw trên máy, không đồng bộ cho cả phòng: ẩn đi.
          // Ảnh chèn bằng công cụ Ảnh/kéo thả mới được đồng bộ.
          UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false } }}
          initialData={{
            elements: [],
            appState: { theme: 'dark' }
          }}
          viewModeEnabled={!canEdit || !snapshotReady}
          theme="dark"
          langCode="vi-VN"
        />
      </div>
    </div>
  );
}

export default memo(WhiteboardTabInner);
