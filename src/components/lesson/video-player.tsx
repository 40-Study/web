"use client";

import { useRef, useState, useEffect, useCallback, type MutableRefObject } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  SkipBack,
  SkipForward,
  Subtitles,
  PictureInPicture2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { useHlsSource } from "@/hooks/use-hls-source";
import { VideoControlMenu } from "./video-control-menu";
import { VideoQualityMenu } from "./video-quality-menu";

/** Nút trong thanh điều khiển video (nền tối): ghost trắng, kích thước gọn như bản tự dựng trước đây. */
const CONTROL_BUTTON_CLASS = "h-auto rounded p-1.5 text-white hover:bg-white/20 hover:text-white";

export interface CaptionTrack {
  lang: string;
  label: string;
  src: string;
}

interface VideoPlayerProps {
  src: string;
  poster?: string;
  captions?: CaptionTrack[];
  onProgress?: (progress: number) => void;
  onComplete?: () => void;
  /**
   * Mỗi tick `timeupdate`. Truyền kèm `playbackRate` và `duration` để hook
   * heartbeat chống tua (contract §1) tự đánh giá mẫu này có nối tiếp khoảng
   * đang phát hay không — player không phán xét thay.
   */
  onTimeUpdate?: (currentTime: number, playbackRate: number, durationSeconds: number) => void;
  /** Bắt đầu phát — hook heartbeat dùng để biết phiên xem thật sự bắt đầu. */
  onPlay?: () => void;
  /** `?` — mở bảng phím tắt (contract §7). */
  onToggleShortcutsHelp?: () => void;
  /** Tạm dừng — hook heartbeat gửi ngay thay vì đợi nhịp 10 giây. */
  onPause?: () => void;
  /** Độ dài media thật (giây) khi nạp metadata — mục lục bài học hiện đúng thời lượng (QA-A-17). */
  onDurationChange?: (seconds: number) => void;
  /** Đổi tốc độ phát — heartbeat cần biết để không tính đoạn phát nhanh là tua. */
  onRateChange?: (rate: number) => void;
  /**
   * Điều khiển player từ ngoài (panel ghi chú/transcript cần seek tới mốc).
   * Hook này KHÔNG bắt buộc: player vẫn chạy đủ nếu không truyền.
   */
  controlRef?: MutableRefObject<VideoPlayerHandle | null>;
  initialTime?: number;
  /**
   * URL video là URL KÝ ngắn hạn (S1): hết hạn giữa chừng backend trả 403. Player gọi hàm này đúng
   * một lần để lấy URL ký mới (thường refetch nội dung bài học) rồi nạp lại đúng vị trí; không xin
   * được thì hiện thông báo lỗi tiếng Việt thay vì khung trắng.
   */
  onSourceExpired?: () => Promise<string | null | undefined>;
  /**
   * Nhận thẻ `<video>` thật khi mount (và `null` khi unmount) — engagement tracker nghe sự kiện
   * media trực tiếp thay vì player phải chuyển tiếp từng loại. Nên truyền callback ổn định.
   */
  onMediaElement?: (element: HTMLVideoElement | null) => void;
  className?: string;
}

/** Lệnh điều khiển từ ngoài — chỉ những gì panel cần, không mở toàn bộ player. */
export interface VideoPlayerHandle {
  /** Nhảy tới giây cụ thể (đã clamp theo thời lượng). */
  seekTo: (seconds: number) => void;
  /** Phát nếu đang dừng, dừng nếu đang phát. */
  togglePlay: () => void;
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
/** Giá trị mục "Tắt" của menu phụ đề (SelectItem/RadioItem không nhận giá trị rỗng). */
const CAPTION_OFF = "off";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function VideoPlayer({
  src,
  poster,
  captions = [],
  onProgress,
  onComplete,
  onTimeUpdate,
  onPlay,
  onPause,
  onDurationChange,
  onRateChange,
  onToggleShortcutsHelp,
  controlRef,
  initialTime = 0,
  onSourceExpired,
  onMediaElement,
  className,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const progressSaveInterval = useRef<NodeJS.Timeout | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [activeCaption, setActiveCaption] = useState<string | null>(null);
  const [buffered, setBuffered] = useState(0);

  // Dropdown states
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showCaptionMenu, setShowCaptionMenu] = useState(false);
  // Khung video để portal các menu (xem VideoControlMenu): lấy sau lần render đầu qua ref callback state.
  const [menuContainer, setMenuContainer] = useState<HTMLDivElement | null>(null);
  const setContainerNode = useCallback((node: HTMLDivElement | null) => {
    containerRef.current = node;
    setMenuContainer(node);
  }, []);

  // Nạp HLS / video thường; tự xin URL ký mới một lần khi bị 403 (hết hạn) — xem useHlsSource.
  const {
    error: sourceError,
    levels: qualityLevels,
    selectedLevel,
    activeLevel,
    selectLevel,
  } = useHlsSource(videoRef, src, {
    startPosition: initialTime,
    refreshSource: onSourceExpired,
  });

  // Cầu cho engagement tracker (nó tự nghe pause/seek/rate trên thẻ video): báo phần tử khi gắn/gỡ.
  useEffect(() => {
    onMediaElement?.(videoRef.current);
    return () => onMediaElement?.(null);
  }, [onMediaElement]);

  // Progress save interval (every 10s)
  useEffect(() => {
    if (isPlaying && onProgress) {
      progressSaveInterval.current = setInterval(() => {
        if (videoRef.current && duration > 0) {
          const progress = (videoRef.current.currentTime / duration) * 100;
          onProgress(progress);
        }
      }, 10000);
    }

    return () => {
      if (progressSaveInterval.current) {
        clearInterval(progressSaveInterval.current);
      }
    };
  }, [isPlaying, duration, onProgress]);

  // Auto-hide controls
  useEffect(() => {
    let hideTimeout: NodeJS.Timeout;

    const handleMouseMove = () => {
      setShowControls(true);
      clearTimeout(hideTimeout);
      if (isPlaying) {
        hideTimeout = setTimeout(() => setShowControls(false), 3000);
      }
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener("mousemove", handleMouseMove);
      container.addEventListener("mouseleave", () => {
        if (isPlaying) setShowControls(false);
      });
    }

    return () => {
      clearTimeout(hideTimeout);
      if (container) {
        container.removeEventListener("mousemove", handleMouseMove);
      }
    };
  }, [isPlaying]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const skipBack = useCallback(() => {
    const video = videoRef.current;
    if (video) video.currentTime = Math.max(0, video.currentTime - 10);
  }, []);

  /**
   * Nhảy tới giây cụ thể theo yêu cầu từ panel ngoài (ghi chú/transcript).
   * Clamp theo thời lượng thật để một mốc ghi chú cũ hơn bản video đang phát
   * không đẩy player ra ngoài cuối file.
   */
  const seekTo = useCallback(
    (seconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      const max = video.duration || duration || seconds;
      video.currentTime = Math.min(Math.max(0, seconds), max);
      setCurrentTime(video.currentTime);
    },
    [duration]
  );

  /**
   * Cầu điều khiển cho panel ngoài. Gán bằng effect (không gán lúc render) để
   * không mutate ref của người khác trong thân render — React StrictMode gọi
   * render hai lần và sẽ thấy ref bị ghi khi chưa commit.
   */
  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = { seekTo, togglePlay };
    return () => {
      controlRef.current = null;
    };
  }, [controlRef, seekTo, togglePlay]);

  const skipForward = useCallback(() => {
    const video = videoRef.current;
    if (video)
      video.currentTime = Math.min(duration, video.currentTime + 10);
  }, [duration]);

  const changeVolume = useCallback((newVolume: number) => {
    const video = videoRef.current;
    if (video) {
      video.volume = newVolume;
      setVolume(newVolume);
      setIsMuted(newVolume === 0);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = !video.muted;
      setIsMuted(video.muted);
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;

    if (document.fullscreenElement) {
      await document.exitFullscreen();
      setIsFullscreen(false);
    } else {
      await container.requestFullscreen();
      setIsFullscreen(true);
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch (error) {
      console.error("PiP not supported:", error);
    }
  }, []);

  const handleSeek = useCallback((seconds: number) => {
    const video = videoRef.current;
    if (video) video.currentTime = seconds;
  }, []);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      setCurrentTime(video.currentTime);
      onTimeUpdate?.(video.currentTime, video.playbackRate || 1, video.duration || duration);

      // Update buffered
      if (video.buffered.length > 0) {
        const bufferedEnd = video.buffered.end(video.buffered.length - 1);
        setBuffered((bufferedEnd / duration) * 100);
      }
    }
  }, [duration, onTimeUpdate]);

  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      setDuration(video.duration);
      // Luồng live/HLS chưa biết độ dài trả Infinity/NaN: không báo số vô nghĩa lên trên.
      if (Number.isFinite(video.duration) && video.duration > 0) onDurationChange?.(video.duration);
      if (initialTime > 0 && video.currentTime === 0) {
        video.currentTime = initialTime;
      }
    }
  }, [initialTime, onDurationChange]);

  const handleEnded = useCallback(() => {
    setIsPlaying(false);
    onComplete?.();
  }, [onComplete]);

  const changePlaybackRate = useCallback((rate: number) => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = rate;
      setPlaybackRate(rate);
      onRateChange?.(rate);
    }
    setShowSpeedMenu(false);
  }, [onRateChange]);

  /**
   * Nhảy tương đối theo số giây (âm = lùi). Dùng cho ← → (5s) và J L (10s) —
   * contract §7. Tua ở đây KHÔNG được tính là đã học: hook heartbeat nhận ra
   * bước nhảy lớn hơn thời gian thực trôi qua nên mở khoảng mới (contract §1).
   */
  const seekBy = useCallback(
    (offsetSeconds: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = Math.min(
        Math.max(0, video.currentTime + offsetSeconds),
        video.duration || video.currentTime + offsetSeconds
      );
    },
    []
  );

  /** Bước tới tốc độ kế tiếp trong PLAYBACK_RATES (contract §7: `,` và `.`). */
  const stepPlaybackRate = useCallback(
    (direction: 1 | -1) => {
      const index = PLAYBACK_RATES.indexOf(playbackRate);
      const next = index >= 0 ? index + direction : 0;
      changePlaybackRate(PLAYBACK_RATES[Math.min(Math.max(next, 0), PLAYBACK_RATES.length - 1)]);
    },
    [playbackRate, changePlaybackRate]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (
        active?.tagName === "INPUT" ||
        active?.tagName === "TEXTAREA" ||
        // Slider (âm lượng/tiến độ) và menu Radix tự xử lý phím mũi tên/Space khi đang focus.
        active?.closest('[role="slider"], [role="menu"]')
      ) {
        return;
      }

      switch (e.code) {
        case "Space":
        case "KeyK":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          skipBack();
          break;
        case "ArrowRight":
          e.preventDefault();
          skipForward();
          break;
        case "KeyJ":
          // Contract §7: J lùi 10 giây.
          e.preventDefault();
          seekBy(-10);
          break;
        case "KeyL":
          // Contract §7: L tới 10 giây.
          e.preventDefault();
          seekBy(10);
          break;
        case "Comma":
          // Contract §7: `,` giảm tốc độ phát một bậc.
          e.preventDefault();
          stepPlaybackRate(-1);
          break;
        case "Period":
          // Contract §7: `.` tăng tốc độ phát một bậc.
          e.preventDefault();
          stepPlaybackRate(1);
          break;
        case "ArrowUp":
          e.preventDefault();
          changeVolume(Math.min(1, volume + 0.1));
          break;
        case "ArrowDown":
          e.preventDefault();
          changeVolume(Math.max(0, volume - 0.1));
          break;
        case "KeyM":
          toggleMute();
          break;
        case "KeyF":
          toggleFullscreen();
          break;
        case "Slash":
          // Contract §7: `?` (Shift + /) mở bảng phím tắt. Trên layout US `?` là
          // Slash+Shift; chấp nhận cả khi không giữ Shift để bàn phím khác cũng mở được.
          if (e.shiftKey || e.key === "?") {
            e.preventDefault();
            onToggleShortcutsHelp?.();
          }
          break;
        case "KeyC":
          // Toggle captions
          if (captions.length > 0) {
            setActiveCaption(activeCaption ? null : captions[0].lang);
          }
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    volume,
    activeCaption,
    captions,
    togglePlay,
    skipBack,
    skipForward,
    seekBy,
    stepPlaybackRate,
    changeVolume,
    toggleMute,
    toggleFullscreen,
    onToggleShortcutsHelp,
  ]);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeCurrentTime = Number.isFinite(currentTime) ? currentTime : 0;

  return (
    <div
      ref={setContainerNode}
      className={cn(
        "relative aspect-video bg-black rounded-lg overflow-hidden group",
        className
      )}
    >
      <video
        ref={videoRef}
        poster={poster}
        className="w-full h-full"
        onClick={togglePlay}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        onPlay={() => {
          setIsPlaying(true);
          onPlay?.();
        }}
        onPause={() => {
          setIsPlaying(false);
          onPause?.();
        }}
        onRateChange={(e) => onRateChange?.(e.currentTarget.playbackRate)}
        playsInline
      >
        {captions.map((track) => (
          <track
            key={track.lang}
            kind="captions"
            src={track.src}
            srcLang={track.lang}
            label={track.label}
          />
        ))}
      </video>

      {/* Lỗi nguồn video (URL hết hạn không xin lại được, video chưa sẵn sàng, mất mạng): luôn có
          thông báo tiếng Việt, không để khung phát trắng. */}
      {sourceError && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black p-6 text-center text-white"
        >
          <p className="max-w-md text-sm">{sourceError}</p>
        </div>
      )}

      {/* Controls overlay */}
      <div
        className={cn(
          "absolute inset-0 bg-black/60",
          "transition-opacity duration-300",
          showControls || !isPlaying ? "opacity-100" : "opacity-0"
        )}
      >
        {/* Center play button */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={togglePlay}
          className="absolute top-1/2 left-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 text-black shadow-lg hover:bg-white hover:text-black active:scale-100"
          aria-label={isPlaying ? "Tạm dừng" : "Phát"}
        >
          {isPlaying ? (
            <Pause className="h-8 w-8 text-black" />
          ) : (
            <Play className="h-8 w-8 text-black ml-1" />
          )}
        </Button>

        {/* Bottom controls */}
        <div className="absolute bottom-0 left-0 right-0 p-2 sm:p-4 space-y-2 sm:space-y-3">
          {/* Progress bar: Slider (kéo/bấm để tua), lớp đã tải sẵn nằm dưới. */}
          <div className="group/progress relative flex h-4 items-center">
            <div className="relative h-1 w-full rounded-full bg-white/30">
              {/* Buffered */}
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-white/50"
                style={{ width: `${buffered}%` }}
              />
              <Slider
                aria-label="Tiến độ video"
                min={0}
                max={safeDuration || 1}
                step={0.1}
                value={[Math.min(safeCurrentTime, safeDuration || 1)]}
                onValueChange={([seconds]) => handleSeek(seconds)}
                className="absolute inset-x-0 -top-2 h-5 [&>span:first-child]:h-1 [&>span:first-child]:bg-transparent [&>span:first-child>span]:bg-primary-500 [&_[role=slider]]:h-3 [&_[role=slider]]:w-3 [&_[role=slider]]:border-0 [&_[role=slider]]:bg-white [&_[role=slider]]:opacity-0 [&_[role=slider]]:transition-opacity focus-within:[&_[role=slider]]:opacity-100 group-hover/progress:[&_[role=slider]]:opacity-100"
              />
            </div>
          </div>

          {/* Control buttons */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-white">
            <div className="flex items-center gap-1 sm:gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={togglePlay}
                className={CONTROL_BUTTON_CLASS}
                aria-label={isPlaying ? "Tạm dừng" : "Phát"}
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="h-5 w-5" />
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={skipBack}
                className={CONTROL_BUTTON_CLASS}
                aria-label="Tua lùi 10 giây"
              >
                <SkipBack className="h-5 w-5" />
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={skipForward}
                className={CONTROL_BUTTON_CLASS}
                aria-label="Tua tới 10 giây"
              >
                <SkipForward className="h-5 w-5" />
              </Button>

              {/* Volume */}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={toggleMute}
                  className={CONTROL_BUTTON_CLASS}
                  aria-label={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-5 w-5" />
                  ) : (
                    <Volume2 className="h-5 w-5" />
                  )}
                </Button>
                <Slider
                  aria-label="Âm lượng"
                  min={0}
                  max={1}
                  step={0.1}
                  value={[isMuted ? 0 : volume]}
                  onValueChange={([next]) => changeVolume(next)}
                  className="hidden w-20 sm:flex [&>span:first-child]:h-1 [&>span:first-child]:bg-white/30 [&>span:first-child>span]:bg-white [&_[role=slider]]:h-3 [&_[role=slider]]:w-3 [&_[role=slider]]:border-0 [&_[role=slider]]:bg-white"
                />
              </div>

              <span className="whitespace-nowrap text-xs sm:text-sm tabular-nums">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-2">
              {/* Captions */}
              {captions.length > 0 && (
                <VideoControlMenu
                  open={showCaptionMenu}
                  onOpenChange={(next) => {
                    setShowCaptionMenu(next);
                    if (next) {
                      setShowSpeedMenu(false);
                      setShowQualityMenu(false);
                    }
                  }}
                  container={menuContainer}
                  value={activeCaption ?? CAPTION_OFF}
                  onValueChange={(lang) => setActiveCaption(lang === CAPTION_OFF ? null : lang)}
                  items={[
                    { value: CAPTION_OFF, label: "Tắt" },
                    ...captions.map((track) => ({ value: track.lang, label: track.label })),
                  ]}
                  trigger={
                    <Button
                      type="button"
                      variant="ghost"
                      className={cn(CONTROL_BUTTON_CLASS, activeCaption && "text-primary-400 hover:text-primary-400")}
                      aria-label="Phụ đề"
                    >
                      <Subtitles className="h-5 w-5" />
                    </Button>
                  }
                />
              )}

              {/* Playback Speed */}
              <VideoControlMenu
                open={showSpeedMenu}
                onOpenChange={(next) => {
                  setShowSpeedMenu(next);
                  if (next) {
                    setShowQualityMenu(false);
                    setShowCaptionMenu(false);
                  }
                }}
                container={menuContainer}
                minWidthClassName="min-w-[100px]"
                value={String(playbackRate)}
                onValueChange={(rate) => changePlaybackRate(Number(rate))}
                items={PLAYBACK_RATES.map((rate) => ({
                  value: String(rate),
                  label: `${rate}x${rate === 1 ? " (Bình thường)" : ""}`,
                }))}
                trigger={
                  <Button
                    type="button"
                    variant="ghost"
                    className={cn(CONTROL_BUTTON_CLASS, "px-2 py-1 text-sm font-normal")}
                    aria-label="Tốc độ phát"
                  >
                    {playbackRate}x
                  </Button>
                }
              />

              {/* Chất lượng (G15): mức THẬT của manifest HLS, đổi `hls.currentLevel`. Không phải
                  HLS qua hls.js (mp4, Safari native) thì không có mức để chọn → ẩn hẳn, không để menu giả. */}
              <VideoQualityMenu
                levels={qualityLevels}
                selectedLevel={selectedLevel}
                activeLevel={activeLevel}
                open={showQualityMenu}
                portalContainer={menuContainer}
                onToggle={() => {
                  setShowQualityMenu(!showQualityMenu);
                  setShowSpeedMenu(false);
                  setShowCaptionMenu(false);
                }}
                onSelect={(index) => {
                  selectLevel(index);
                  setShowQualityMenu(false);
                }}
              />

              {/* PiP */}
              <Button
                type="button"
                variant="ghost"
                onClick={togglePiP}
                className={cn(CONTROL_BUTTON_CLASS, "hidden sm:inline-flex")}
                aria-label="Thu nhỏ màn hình (Picture in Picture)"
              >
                <PictureInPicture2 className="h-5 w-5" />
              </Button>

              {/* Fullscreen */}
              <Button
                type="button"
                variant="ghost"
                onClick={toggleFullscreen}
                className={CONTROL_BUTTON_CLASS}
                aria-label={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
              >
                {isFullscreen ? (
                  <Minimize className="h-5 w-5" />
                ) : (
                  <Maximize className="h-5 w-5" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
