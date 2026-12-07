"use client";

import { useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useHlsSource } from "@/hooks/use-hls-source";
import { useLessonVideoSource } from "@/hooks/use-lesson-video-source";
import { pickVideoSource, VIDEO_PROCESSING_MESSAGE } from "@/lib/hls-playback";
import type { LessonContent } from "@/services/lesson-content.service";

// ─── Video Preview Modal ────────────────────────────────────────────────────

/** Nội dung đang xem thử + hàm lấy lại nội dung mới (URL ký mới) khi URL hiện tại hết hạn. */
export interface PreviewingVideo {
  content: LessonContent;
  refreshContent: () => Promise<LessonContent | undefined>;
}

export function VideoPreviewModal({
  open,
  onOpenChange,
  previewing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  previewing: PreviewingVideo | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const content = previewing?.content ?? null;

  // S1: video HLS chỉ phát được bằng URL KÝ do API cấp (`video_hls_url`); học viên/khách không còn
  // nhận file gốc, nên khi HLS chưa xong chỉ có thể báo "đang xử lý".
  const { source, src, isChecking } = useLessonVideoSource(content, open);

  const refreshContent = previewing?.refreshContent;
  const refreshSource = useCallback(async () => {
    const fresh = await refreshContent?.();
    const next = pickVideoSource(fresh, true);
    return next.state === "ready" ? next.src : null;
  }, [refreshContent]);

  const { error: playbackError } = useHlsSource(videoRef, src, {
    autoPlay: true,
    refreshSource,
    hlsConfig: {
      maxBufferLength: 30,
      maxMaxBufferLength: 60,
      maxBufferSize: 10 * 1000 * 1000,
      startLevel: 0,
      abrMaxWithRealBitrate: true,
      abrBandWidthFactor: 0.7,
    },
  });

  const emptyMessage =
    source.state === "processing" ? VIDEO_PROCESSING_MESSAGE : "Video chưa được upload hoặc đang xử lý";

  if (!content) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{content.title}</DialogTitle>
          <DialogDescription>Xem trước video bài giảng</DialogDescription>
        </DialogHeader>

        <div className="aspect-video bg-black rounded-lg overflow-hidden relative">
          {isChecking ? (
            <div className="absolute inset-0 flex items-center justify-center text-white">
              <div className="text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-2"></div>
                <p className="text-sm text-gray-400">Đang tải video...</p>
              </div>
            </div>
          ) : src ? (
            <>
              <video
                ref={videoRef}
                controls
                className="w-full h-full"
              >
                Trình duyệt không hỗ trợ video.
              </video>
              {playbackError && (
                <div
                  role="alert"
                  className="absolute inset-0 flex items-center justify-center bg-black/80 text-white text-center p-4"
                >
                  <p className="text-red-400 mb-2">{playbackError}</p>
                </div>
              )}
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center p-4 text-center text-white">
              <p>{emptyMessage}</p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
