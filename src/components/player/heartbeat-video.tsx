"use client";

/**
 * Video + heartbeat chống tua (contract §1).
 *
 * Tách khỏi trang learn vì đây là chỗ duy nhất biết nối `VideoPlayer` với
 * `useVideoProgress`: player phát ra tick `timeupdate`/`play`/`pause`, hook gom
 * khoảng đã phát thật rồi gửi lên server, server trả `watched_pct`/`status`.
 *
 * Sau khi server chốt tiến độ, curriculum bị invalidate để sidebar đổi trạng
 * thái bài (completed / bài kế tiếp được mở khoá) mà không cần F5.
 */

import { useCallback, useRef, type MutableRefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  VideoPlayer,
  type CaptionTrack,
  type VideoPlayerHandle,
} from "@/components/lesson/video-player";
import { useVideoProgress } from "@/hooks/use-video-progress";
import type { LessonProgressResponse } from "@/services/enrollment.service";
import { invalidateAfterLessonProgress } from "./lesson-progress-sync";

interface HeartbeatVideoProps {
  src: string;
  lessonId: string;
  /** Vị trí resume (giây) — đã qua `resolveResumeSeconds`. */
  resumeSeconds: number;
  /** Phụ đề WebVTT của bài (contract §4); `null` = không có. */
  subtitleUrl?: string | null;
  /** Bật/tắt phụ đề từ phím tắt C của trang (contract §7). */
  captionsEnabled?: boolean;
  courseId?: string;
  /**
   * Quan sát thêm mỗi tick `timeupdate` (ví dụ để panel ghi chú biết giây hiện tại).
   * Chỉ là *thêm*: heartbeat vẫn luôn chạy — truyền prop này KHÔNG tắt chống tua.
   */
  onTimeUpdate?: (currentTime: number, playbackRate: number, durationSeconds: number) => void;
  onProgressChange?: (progress: LessonProgressResponse) => void;
  /** Báo lên trang mỗi tick — panel ghi chú dùng để biết giây hiện tại. */
  onClockTick?: (currentTime: number) => void;
  /** Player đang phát hay không — phím tắt Space cần biết để không "phát" hai lần. */
  onPlayingChange?: (isPlaying: boolean) => void;
  /** Cầu điều khiển ra ngoài: panel ghi chú/transcript cần seek tới mốc. */
  controlRef?: MutableRefObject<VideoPlayerHandle | null>;
  /** `?` — mở bảng phím tắt; player bắt phím, trang quyết định hiện gì. */
  onToggleShortcutsHelp?: () => void;
  /** Xin URL video ký mới khi URL hiện tại hết hạn (403) — chuyển thẳng cho player. */
  onSourceExpired?: () => Promise<string | null | undefined>;
  /** Độ dài media thật (giây) khi video nạp metadata — chuyển thẳng cho player. */
  onDurationChange?: (seconds: number) => void;
  /** Thẻ `<video>` thật cho engagement tracker (G2) — chuyển thẳng cho player. */
  onMediaElement?: (element: HTMLVideoElement | null) => void;
  className?: string;
}

export function HeartbeatVideo({
  src,
  lessonId,
  resumeSeconds,
  subtitleUrl,
  captionsEnabled = true,
  courseId,
  onTimeUpdate,
  onProgressChange,
  onClockTick,
  onPlayingChange,
  controlRef,
  onToggleShortcutsHelp,
  onSourceExpired,
  onDurationChange,
  onMediaElement,
  className,
}: HeartbeatVideoProps) {
  const queryClient = useQueryClient();
  // Bài nào đã làm mới sidebar rồi. `completed` là trạng thái dính: bài đã xong thì MỌI heartbeat
  // đều trả `completed` — refetch mỗi 10 giây vừa phí request vừa kéo theo render lại trang học.
  const syncedLessonRef = useRef<string | null>(null);

  const handleProgressChange = useCallback(
    (progress: LessonProgressResponse) => {
      onProgressChange?.(progress);
      // Chỉ refetch khi có gì đó thật sự đổi, và một lần cho mỗi bài.
      if (
        (progress.status === "completed" || progress.next_lesson_unlocked) &&
        syncedLessonRef.current !== lessonId
      ) {
        syncedLessonRef.current = lessonId;
        // Review PR #26 MAJOR #2 (regression S-P0-4): gồm cả ["enrollments"] mà
        // PlayerLessonSidebar đọc % tiến độ — xem invalidateAfterLessonProgress.
        invalidateAfterLessonProgress(queryClient, courseId);
      }
    },
    [courseId, lessonId, onProgressChange, queryClient]
  );

  const { handleTimeUpdate, flushNow } = useVideoProgress({
    lessonId,
    initialPositionSeconds: resumeSeconds,
    onProgressChange: handleProgressChange,
  });

  /**
   * Luôn chạy heartbeat trước, rồi mới báo cho bên ngoài. Nếu để bên ngoài thay
   * thế (`onTimeUpdate ?? handleTimeUpdate`) thì chỉ cần một panel cần giây hiện
   * tại là chống tua tắt im lặng — hỏng đúng thứ khó phát hiện nhất.
   */
  const handleTick = useCallback(
    (currentTime: number, playbackRate: number, durationSeconds: number) => {
      handleTimeUpdate(currentTime, playbackRate, durationSeconds);
      onTimeUpdate?.(currentTime, playbackRate, durationSeconds);
      onClockTick?.(currentTime);
    },
    [handleTimeUpdate, onTimeUpdate, onClockTick]
  );

  const captions: CaptionTrack[] =
    subtitleUrl && captionsEnabled
      ? [{ lang: "vi", label: "Tiếng Việt", src: subtitleUrl }]
      : [];

  return (
    <VideoPlayer
      src={src}
      className={className ?? "rounded-none"}
      initialTime={resumeSeconds}
      captions={captions}
      onTimeUpdate={handleTick}
      onPlay={() => onPlayingChange?.(true)}
      onPause={() => {
        onPlayingChange?.(false);
        flushNow();
      }}
      controlRef={controlRef}
      onToggleShortcutsHelp={onToggleShortcutsHelp}
      onSourceExpired={onSourceExpired}
      onDurationChange={onDurationChange}
      onMediaElement={onMediaElement}
    />
  );
}
