"use client";

/**
 * Gắn nguồn video (HLS hoặc file thường) vào một `<video>` và xử lý URL KÝ hết hạn (S1, QA 260929).
 *
 * `/api/hls/*` chỉ phục vụ URL có chữ ký ngắn hạn (xem `lib/hls-playback.ts`). Giữa lúc xem, chữ ký
 * có thể hết hạn — backend trả 403. Khi đó hook gọi `refreshSource` ĐÚNG MỘT LẦN để lấy URL ký mới
 * (thường là refetch API nội dung bài học), nạp lại đúng vị trí đang xem. Xin mới mà vẫn lỗi, hoặc
 * không xin được, thì `error` mang thông báo tiếng Việt để player hiển thị — không để khung trắng.
 *
 * Bộ đếm "đã xin lại" được đặt lại khi phát lại thành công (segment tải được), nên hết hạn lần
 * thứ hai sau vài giờ vẫn được xin lại một lần nữa.
 */

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { HlsConfig } from "hls.js";
import { isHlsAuthFailure, playbackErrorMessage } from "@/lib/hls-playback";

/** `hls.currentLevel = -1` = để hls.js tự chọn mức theo băng thông (ABR). */
export const AUTO_LEVEL = -1;

export interface HlsQualityLevel {
  /** Chỉ số trong `hls.levels` — giá trị gán vào `hls.currentLevel`. */
  index: number;
  height: number;
  bitrate: number;
  /** "720p"; manifest thiếu độ phân giải thì theo bitrate ("800 kbps"). */
  label: string;
}

/**
 * Map `hls.levels` sang mức hiển thị, sắp cao → thấp. Giữ `index` gốc vì đó là thứ hls.js cần.
 * Hai mức cùng chiều cao (khác bitrate) thì thêm bitrate vào nhãn để menu không có hai dòng "720p".
 */
export function toQualityLevels(raw: ReadonlyArray<{ height?: number; bitrate?: number }>): HlsQualityLevel[] {
  const heights = raw.map((l) => l.height ?? 0);
  return raw
    .map((l, index) => {
      const height = l.height ?? 0;
      const bitrate = l.bitrate ?? 0;
      const kbps = `${Math.round(bitrate / 1000)} kbps`;
      const duplicated = height > 0 && heights.filter((h) => h === height).length > 1;
      const label = height > 0 ? (duplicated ? `${height}p · ${kbps}` : `${height}p`) : kbps;
      return { index, height, bitrate, label };
    })
    .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
}

/** Phần hls.js mà hook điều khiển chất lượng cần — tách để test không phụ thuộc lớp Hls thật. */
interface HlsLevelControl {
  currentLevel: number;
  destroy: () => void;
}

export interface UseHlsSourceResult {
  error: string | null;
  /** Các mức chất lượng của manifest (G15). Rỗng khi không phải hls.js (Safari native, mp4). */
  levels: HlsQualityLevel[];
  /** Mức NGƯỜI DÙNG chọn; `AUTO_LEVEL` (-1) = để hls.js tự chọn theo băng thông (ABR). */
  selectedLevel: number;
  /** Mức ĐANG phát thật (sau `LEVEL_SWITCHED`); `null` khi chưa biết. */
  activeLevel: number | null;
  /** Đổi `hls.currentLevel` — `AUTO_LEVEL` bật lại ABR. */
  selectLevel: (index: number) => void;
}

export interface UseHlsSourceOptions {
  /**
   * Vị trí bắt đầu (giây), chỉ áp dụng khi NẠP NGUỒN (video mới hoặc URL ký mới). Đổi giá trị này
   * giữa lúc đang phát KHÔNG nạp lại: trang học tính số này từ `last_position_seconds` mà heartbeat
   * cập nhật mỗi 10 giây — nạp lại theo nó làm video dừng liên tục.
   */
  startPosition?: number;
  /** Tự phát khi manifest sẵn sàng (cửa sổ xem thử); player chính để người dùng bấm phát. */
  autoPlay?: boolean;
  /** Xin URL ký mới khi bị 403. Trả `null`/throw nếu không xin được. */
  refreshSource?: () => Promise<string | null | undefined>;
  hlsConfig?: Partial<HlsConfig>;
}

/** URL bỏ query (chữ ký) — hai URL ký của cùng một video có cùng khoá này. */
function resourceKeyOf(url: string): string {
  const i = url.indexOf("?");
  return i < 0 ? url : url.slice(0, i);
}

export function useHlsSource(
  videoRef: RefObject<HTMLVideoElement>,
  src: string | null,
  { startPosition = 0, autoPlay = false, refreshSource, hlsConfig }: UseHlsSourceOptions = {}
): UseHlsSourceResult {
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<HlsQualityLevel[]>([]);
  const [selectedLevel, setSelectedLevel] = useState(AUTO_LEVEL);
  const [activeLevel, setActiveLevel] = useState<number | null>(null);
  const hlsRef = useRef<HlsLevelControl | null>(null);
  // Mức đã chọn phải sống qua lần nạp lại do URL ký hết hạn (instance hls.js mới).
  const selectedLevelRef = useRef(AUTO_LEVEL);
  const [activeSrc, setActiveSrc] = useState<string | null>(src);
  // Đợi `<video>` gắn vào DOM (Dialog/Portal có thể mount trễ một nhịp so với effect).
  const [mountTick, setMountTick] = useState(0);

  const refreshedRef = useRef(false);
  const resourceKeyRef = useRef<string | null>(src ? resourceKeyOf(src) : null);
  const errorRef = useRef<string | null>(null);
  errorRef.current = error;
  const resumeAtRef = useRef<number | null>(null);
  // Giữ bản mới nhất mà không nạp lại player mỗi lần cha render (callback thường là closure mới).
  const refreshRef = useRef(refreshSource);
  refreshRef.current = refreshSource;
  const hlsConfigRef = useRef(hlsConfig);
  hlsConfigRef.current = hlsConfig;
  // Đọc lúc nạp nguồn, không nằm trong deps của effect nạp — xem chú thích `startPosition`.
  const startPositionRef = useRef(startPosition);
  startPositionRef.current = startPosition;

  // Đồng bộ với prop `src`. Cha refetch nội dung bài học (đổi tab, quay lại cửa sổ...) sẽ nhận URL
  // ký MỚI cho cùng một video: chỉ chữ ký đổi thì KHÔNG nạp lại — nếu không mỗi lần refetch video
  // sẽ nhảy về đầu. Chữ ký mới chỉ được dùng khi (a) là video khác, hoặc (b) player đang báo lỗi
  // (tự hồi phục khi cha đã có URL ký còn hạn). Hết hạn giữa chừng do onAuthFailure xử lý.
  useEffect(() => {
    const key = src ? resourceKeyOf(src) : null;
    if (src !== null && key === resourceKeyRef.current && !errorRef.current) return;
    // Video KHÁC thì mức chất lượng cũ vô nghĩa (danh sách level khác) — về Tự động.
    if (key !== resourceKeyRef.current) {
      selectedLevelRef.current = AUTO_LEVEL;
      setSelectedLevel(AUTO_LEVEL);
      setLevels([]);
      setActiveLevel(null);
    }
    resourceKeyRef.current = key;
    refreshedRef.current = false;
    setError(null);
    setActiveSrc(src);
  }, [src]);

  const selectLevel = useCallback((index: number) => {
    selectedLevelRef.current = index;
    setSelectedLevel(index);
    // Gán `currentLevel` (không phải `nextLevel`): đổi ngay, xả buffer mức cũ — người dùng chọn
    // 1080p muốn thấy nét ngay chứ không đợi hết đoạn đã tải.
    if (hlsRef.current) hlsRef.current.currentLevel = index;
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!activeSrc) return;
    if (!video) {
      const id = requestAnimationFrame(() => setMountTick((n) => n + 1));
      return () => cancelAnimationFrame(id);
    }

    let cancelled = false;
    let hls: { destroy: () => void } | null = null;
    const startAt = resumeAtRef.current ?? startPositionRef.current;
    resumeAtRef.current = null;

    // URL có chữ ký -> lỗi này là hết hạn; URL ngoài hệ thống (không ký) thì chỉ là tải hỏng.
    const failKind = activeSrc.includes("sig=") ? "expired" : "failed";
    const onAuthFailure = async () => {
      const resumeAt = video.currentTime || startAt;
      if (refreshedRef.current || !refreshRef.current) {
        if (!cancelled) setError(playbackErrorMessage(failKind));
        return;
      }
      refreshedRef.current = true;
      try {
        const next = await refreshRef.current();
        if (cancelled) return;
        if (!next || next === activeSrc) {
          setError(playbackErrorMessage(failKind));
          return;
        }
        resumeAtRef.current = resumeAt;
        setActiveSrc(next);
      } catch {
        if (!cancelled) setError(playbackErrorMessage(failKind));
      }
    };

    if (activeSrc.includes(".m3u8")) {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          const instance = new Hls({ startPosition: startAt, ...hlsConfigRef.current });
          hls = instance;
          hlsRef.current = instance;
          let mediaRecovered = false;
          instance.on(Hls.Events.FRAG_LOADED, () => {
            refreshedRef.current = false;
          });
          instance.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
            if (cancelled) return;
            const parsed = toQualityLevels(data.levels);
            setLevels(parsed);
            // Áp lại lựa chọn cũ sau khi nạp lại (URL ký mới) nếu mức đó vẫn tồn tại.
            const wanted = selectedLevelRef.current;
            if (wanted !== AUTO_LEVEL && wanted < data.levels.length) instance.currentLevel = wanted;
          });
          instance.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
            if (!cancelled) setActiveLevel(data.level);
          });
          if (autoPlay) {
            instance.on(Hls.Events.MANIFEST_PARSED, () => {
              video.play().catch(() => {});
            });
          }
          instance.on(Hls.Events.ERROR, (_event, data) => {
            // 403 ở BẤT KỲ lỗi nào (kể cả chưa fatal) = chữ ký bị từ chối; hls.js không tự thử lại 4xx.
            if (isHlsAuthFailure(data)) {
              instance.destroy();
              hls = null;
              void onAuthFailure();
              return;
            }
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
              mediaRecovered = true;
              instance.recoverMediaError();
              return;
            }
            instance.destroy();
            hls = null;
            // Manifest không phải m3u8 (vd backend trả 202 "đang xử lý") -> nói rõ lý do.
            setError(
              playbackErrorMessage(
                data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR ? "processing" : "failed"
              )
            );
          });
          instance.loadSource(activeSrc);
          instance.attachMedia(video);
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          // Safari phát HLS gốc — không có sự kiện 403 chi tiết, coi lỗi media là có thể hết hạn.
          video.src = activeSrc;
          video.onerror = () => void onAuthFailure();
          if (startAt > 0) video.currentTime = startAt;
          if (autoPlay) video.play().catch(() => {});
        } else {
          setError(playbackErrorMessage("failed"));
        }
      });
    } else {
      video.src = activeSrc;
      video.onerror = () => void onAuthFailure();
      if (startAt > 0) video.currentTime = startAt;
      if (autoPlay) video.play().catch(() => {});
    }

    return () => {
      cancelled = true;
      if (hlsRef.current === hls) hlsRef.current = null;
      hls?.destroy();
      video.onerror = null;
    };
  }, [activeSrc, autoPlay, videoRef, mountTick]);

  return { error, levels, selectedLevel, activeLevel, selectLevel };
}
