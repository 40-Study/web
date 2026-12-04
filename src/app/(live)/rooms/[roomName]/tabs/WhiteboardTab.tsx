'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, memo, useCallback, useState, type DragEvent } from 'react';
import { api, MeetApiError } from '@/lib/meet/api';
import { Button } from '@/components/ui/button';
import { CursorManager, CursorData, ViewportState } from '@/lib/meet/realtime-cursors';
import {
  UNSUPPORTED_FILE_MESSAGE,
  WhiteboardFiles,
  isLocalDataURL,
  isSupportedImageFile,
  pickReferencedFiles,
  resolveFilesForEditor,
  sanitizeWhiteboardFiles,
  uploadWhiteboardImage,
} from './whiteboard-files';
import '@excalidraw/excalidraw/index.css';

const Excalidraw = dynamic(
  async () => (await import('@excalidraw/excalidraw')).Excalidraw,
  { ssr: false }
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
  // Thông báo về ảnh (thả file không phải ảnh, tải ảnh lên lỗi) — tự ẩn sau vài giây.
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const fileNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showFileNotice = useCallback((message: string) => {
    setFileNotice(message);
    if (fileNoticeTimerRef.current) clearTimeout(fileNoticeTimerRef.current);
    fileNoticeTimerRef.current = setTimeout(() => setFileNotice(null), 5000);
  }, []);
  useEffect(() => () => {
    if (fileNoticeTimerRef.current) clearTimeout(fileNoticeTimerRef.current);
  }, []);

  // Ảnh đã có URL trên server (của mình đã tải lên, của người khác, của snapshot).
  // Chỉ map fileId -> URL này đi qua LiveKit/snapshot, không bao giờ base64.
  const remoteFilesRef = useRef<WhiteboardFiles>({});
  const uploadingRef = useRef(new Set<string>());
  const failedUploadsRef = useRef(new Set<string>());
  const latestElementsRef = useRef<readonly any[]>([]);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  // Ref to track latest isPublished for cursor callback
  const isPublishedRef = useRef(isPublished);
  useEffect(() => {
    isPublishedRef.current = isPublished;
  }, [isPublished]);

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

  // ===== BROADCAST CHANGES =====
  const broadcastChanges = useCallback((elements: readonly any[], force = false) => {
    if (!loadedRef.current || isRemoteRef.current) return;
    if (!isHost && !isPublished) return;

    const serialized = JSON.stringify(elements);
    if (!force && serialized === lastBroadcastRef.current) return;
    lastBroadcastRef.current = serialized;

    // Ảnh đi kèm: chỉ URL của ảnh còn trên bảng (gói LiveKit nhỏ, không gửi base64).
    const files = pickReferencedFiles(elements, remoteFilesRef.current);
    const hasFiles = Object.keys(files).length > 0;

    // Broadcast via LiveKit
    onBroadcast?.({
      type: 'whiteboard_event',
      action: 'update',
      payload: hasFiles ? JSON.stringify({ elements, files }) : serialized,
      senderId: currentUserId,
    });

    // Save to backend
    api.post(`/whiteboard/${sessionId}/snapshot`, hasFiles ? { elements, files } : { elements }).then(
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
  }, [onBroadcast, isHost, isPublished, currentUserId, sessionId]);

  // ===== ẢNH: TẢI LÊN ẢNH MỚI CHÈN =====
  const uploadNewFiles = useCallback((files: Record<string, any> | undefined) => {
    if (!files || (!isHost && !isPublished)) return;
    for (const [fileId, file] of Object.entries(files)) {
      if (remoteFilesRef.current[fileId] || uploadingRef.current.has(fileId) || failedUploadsRef.current.has(fileId)) continue;
      if (!isLocalDataURL(file?.dataURL)) continue;
      const mimeType: string = file.mimeType ?? 'image/png';
      uploadingRef.current.add(fileId);
      uploadWhiteboardImage(fileId, mimeType, file.dataURL).then(
        (url) => {
          uploadingRef.current.delete(fileId);
          remoteFilesRef.current[fileId] = { id: fileId, mimeType, dataURL: url, created: file.created ?? Date.now() };
          // Gửi lại cảnh kèm URL ảnh để máy khác hiện được ảnh và snapshot lưu ảnh.
          if (aliveRef.current) broadcastChanges(latestElementsRef.current, true);
        },
        () => {
          uploadingRef.current.delete(fileId);
          failedUploadsRef.current.add(fileId);
          if (aliveRef.current) showFileNotice('Không tải được ảnh lên nên người khác chưa thấy ảnh này. Hãy thử ảnh PNG/JPG nhỏ hơn.');
        }
      );
    }
  }, [isHost, isPublished, broadcastChanges, showFileNotice]);

  // ===== ẢNH: NHẬN ẢNH TỪ NGƯỜI KHÁC / SNAPSHOT =====
  const applyRemoteFiles = useCallback((raw: unknown) => {
    const incoming = sanitizeWhiteboardFiles(raw);
    const fresh: WhiteboardFiles = {};
    for (const [fileId, file] of Object.entries(incoming)) {
      if (remoteFilesRef.current[fileId]) continue;
      // Ghi nhận ngay để onChange sau addFiles không tải lại ảnh này lên.
      remoteFilesRef.current[fileId] = file;
      fresh[fileId] = file;
    }
    if (Object.keys(fresh).length === 0) return;
    void resolveFilesForEditor(fresh).then((list) => {
      if (aliveRef.current && excalidrawRef.current) excalidrawRef.current.addFiles(list);
    });
  }, []);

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

    latestElementsRef.current = elements;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const serialized = JSON.stringify(elements);
    if (isRemoteRef.current) { lastBroadcastRef.current = serialized; return; }
    if (!loadedRef.current) return;
    uploadNewFiles(files);
    if (serialized === lastBroadcastRef.current) return;
    debounceRef.current = setTimeout(() => broadcastChanges(elements), 100);
  }, [broadcastChanges, uploadNewFiles]);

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
        type Snapshot = { elements?: unknown[]; files?: unknown };
        const snapshot = (res as Snapshot & { data?: Snapshot });
        const elements = (snapshot.data ?? snapshot).elements ?? [];
        isRemoteRef.current = true;
        lastBroadcastRef.current = JSON.stringify(elements);
        latestElementsRef.current = elements;
        excalidrawRef.current.updateScene({ elements });
        applyRemoteFiles((snapshot.data ?? snapshot).files);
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
  }, [sessionId, editorReady, applyRemoteFiles]);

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

    // Whiteboard updates - MERGE
    if (type === 'whiteboard_event' && action === 'update' && payload) {
      try {
        const data = typeof payload === 'string' ? JSON.parse(payload) : payload;
        const remoteElements = data.elements || (Array.isArray(data) ? data : null);
        if (!Array.isArray(data) && data.files) applyRemoteFiles(data.files);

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
          latestElementsRef.current = merged;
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
  }, [remoteWhiteboardEvent, currentUserId, applyRemoteFiles]);

  // Sync props
  useEffect(() => {
    setIsShared(initialShared);
  }, [initialShared]);

  useEffect(() => {
    setIsPublished(initialPublished);
  }, [initialPublished]);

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

  // Thả file vào bảng: chỉ nhận ảnh. Excalidraw tự mở file .excalidraw (thay cả
  // bảng) và báo lỗi tiếng Anh khó hiểu với docx/pdf — chặn trước ở pha capture.
  const handleDropCapture = (event: DragEvent<HTMLDivElement>) => {
    const dropped = Array.from(event.dataTransfer?.files ?? []);
    if (dropped.length === 0 || dropped.every(isSupportedImageFile)) return;
    event.preventDefault();
    event.stopPropagation();
    showFileNotice(UNSUPPORTED_FILE_MESSAGE);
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
            {isHost ? 'Host' : canEdit ? 'Có thể vẽ' : 'Chỉ xem'}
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
              {/* Lock button - lock icon */}
              <Button variant="ghost" className="h-auto whitespace-normal text-[length:inherit]"
                type="button"
                onClick={handlePublish}
                title={isPublished ? 'Khoá quyền vẽ' : 'Mở khoá quyền vẽ'}
                aria-label={isPublished ? 'Khoá quyền vẽ của học sinh' : 'Mở khoá quyền vẽ cho học sinh'}
                aria-pressed={isPublished}
                style={{
                  minWidth: '40px',
                  minHeight: '40px',
                  background: isPublished ? 'rgba(74,222,128,0.15)' : 'transparent',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '0.35rem',
                  color: isPublished ? '#4ade80' : 'rgba(255,255,255,0.4)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                  {isPublished ? <path d="M7 11V7a5 5 0 0 1 9.9-1"/> : <path d="M7 11V7a5 5 0 0 1 10 0v4"/>}
                </svg>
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

      {fileNotice && (
        <div role="status" style={{
          background: 'rgba(251,191,36,0.12)',
          borderBottom: '1px solid rgba(251,191,36,0.25)',
          padding: '0.4rem 0.75rem',
          fontSize: '0.7rem',
          color: '#fbbf24',
          fontWeight: 500,
        }}>
          {fileNotice}
        </div>
      )}

      {/* Canvas - rely on Excalidraw's built-in dark theme */}
      <div ref={containerRef} onDropCapture={handleDropCapture} style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        <Excalidraw
          excalidrawAPI={(api) => {
            excalidrawRef.current = api;
            setEditorReady(true);
          }}
          onChange={handleChange}
          initialData={{
            elements: [],
            appState: { theme: 'dark' }
          }}
          viewModeEnabled={!canEdit || !snapshotReady}
          theme="dark"
          langCode="vi-VN"
          UIOptions={{
            canvasActions: {
              // Chỉ nạp/lưu được file .excalidraw — người dùng tưởng là mở ảnh/docx
              // rồi không thấy gì, nên ẩn. Chèn ảnh dùng công cụ Ảnh hoặc kéo thả.
              loadScene: false,
              saveToActiveFile: false,
            },
          }}
        />
      </div>
    </div>
  );
}

export default memo(WhiteboardTabInner);
