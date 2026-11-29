"use client";

/**
 * Engagement tracker của bài video (G2, contract C1).
 *
 * Vòng đời phiên: tạo phiên khi vào bài → gom sự kiện hành vi → gửi lô mỗi ~15s (và `sendBeacon` khi
 * ẩn tab / rời trang) → `end` khi video kết thúc, khi người học bấm "Kết thúc phiên", khi đổi bài
 * hoặc rời trang. Sau `end`, lần `play` kế tiếp mở phiên MỚI (xem lại sau khi đã nhận phản hồi).
 *
 * Nguyên tắc:
 *  - KHÔNG làm hỏng player: mọi lỗi nuốt ở đây. API chưa có (404/501/503) hoặc không được phép
 *    (401/403) → tắt tracker im lặng tới khi đổi bài. Lỗi mạng/5xx → giữ hàng đợi, thử lại nhịp sau.
 *  - Quyền riêng tư: chỉ đếm/đánh dấu LOẠI tương tác, không đọc phím nào được gõ, không đọc nội dung.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, AuthError } from "@/lib/errors";
import {
  MAX_EVENTS_PER_BATCH,
  learningSessionService,
  type EngagementEvent,
  type EngagementEventType,
  type SessionFeedback,
} from "@/services/learning-session.service";

/** Nhịp gửi lô sự kiện. */
export const EVENT_FLUSH_INTERVAL_MS = 15_000;
/** Không chuột/phím/cuộn/chạm trong khoảng này KHI VIDEO ĐANG CHẠY → `idle_start`. */
export const IDLE_THRESHOLD_MS = 60_000;
/** `interaction` tối đa một lần mỗi khoảng này — đủ để biết "còn ở đó", không spam. */
export const INTERACTION_THROTTLE_MS = 10_000;
/** Tua dưới ngưỡng này (giây) là nhiễu (phím mũi tên giữ lâu, làm tròn) — bỏ. */
const MIN_SEEK_DELTA_SECONDS = 1;
/** Trần hàng đợi khi mạng hỏng lâu: bỏ sự kiện cũ nhất thay vì phình bộ nhớ. */
const MAX_QUEUED_EVENTS = MAX_EVENTS_PER_BATCH * 5;
/** Tạo phiên lỗi mạng quá số lần này thì thôi (tới khi đổi bài). */
const MAX_CREATE_ATTEMPTS = 3;

type TrackerStatus = "idle" | "creating" | "active" | "ended" | "disabled";

/** Lỗi nghĩa là "tính năng không có / không dành cho bạn" — đừng thử lại. */
export function isTrackingUnavailable(error: unknown): boolean {
  if (error instanceof AuthError) return true;
  if (!(error instanceof ApiError)) return false;
  return [403, 404, 405, 501, 503].includes(error.status);
}

const isSessionEnded = (error: unknown) => error instanceof ApiError && error.status === 409;

const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;

export interface UseEngagementTrackerOptions {
  lessonId: string;
  /** Tắt hẳn (bài không phải video, bài khoá...). */
  enabled?: boolean;
}

export interface UseEngagementTrackerResult {
  /** Gắn vào `VideoPlayer` qua `onMediaElement` (ổn định giữa các render). */
  bindMedia: (element: HTMLVideoElement | null) => void;
  /** Kết thúc phiên hiện tại và lấy phản hồi (null nếu không có phiên / API không khả dụng). */
  endSession: () => Promise<SessionFeedback | null>;
  /** Phản hồi của phiên vừa kết thúc (thẻ cuối phiên). */
  feedback: SessionFeedback | null;
  dismissFeedback: () => void;
  /** Có phiên đang chạy — để hiện nút "Kết thúc phiên". */
  isActive: boolean;
}

export function useEngagementTracker({
  lessonId,
  enabled = true,
}: UseEngagementTrackerOptions): UseEngagementTrackerResult {
  const [media, setMedia] = useState<HTMLVideoElement | null>(null);
  const [feedback, setFeedback] = useState<SessionFeedback | null>(null);
  const [isActive, setIsActive] = useState(false);

  const statusRef = useRef<TrackerStatus>("idle");
  const sessionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef(0);
  const queueRef = useRef<EngagementEvent[]>([]);
  const flushPromiseRef = useRef<Promise<void> | null>(null);
  const createAttemptsRef = useRef(0);
  /**
   * Thế hệ của lần tạo phiên. Kết quả `create` của thế hệ cũ (StrictMode mount→unmount→mount,
   * đổi bài khi đang chờ) không được nhận làm phiên hiện tại — chỉ kết thúc nó cho sạch.
   */
  const generationRef = useRef(0);
  const lessonIdRef = useRef(lessonId);

  const setStatus = useCallback((next: TrackerStatus) => {
    statusRef.current = next;
    setIsActive(next === "active" || next === "creating");
  }, []);

  const startSession = useCallback(() => {
    if (statusRef.current !== "idle" && statusRef.current !== "ended") return;
    setStatus("creating");
    startedAtRef.current = Date.now();
    createAttemptsRef.current += 1;
    const generation = ++generationRef.current;
    learningSessionService
      .create(lessonIdRef.current, new Date(startedAtRef.current).toISOString())
      .then((sessionId) => {
        // Đã đổi bài/tắt trong lúc chờ: phiên này mồ côi, kết thúc luôn để backend không giữ phiên treo.
        if (generation !== generationRef.current || statusRef.current !== "creating") {
          void learningSessionService.end(sessionId).catch(() => {});
          return;
        }
        sessionIdRef.current = sessionId;
        createAttemptsRef.current = 0;
        setStatus("active");
      })
      .catch((error) => {
        if (generation !== generationRef.current || statusRef.current !== "creating") return;
        const giveUp = isTrackingUnavailable(error) || createAttemptsRef.current >= MAX_CREATE_ATTEMPTS;
        queueRef.current = [];
        setStatus(giveUp ? "disabled" : "idle");
      });
  }, [setStatus]);

  const record = useCallback(
    (type: EngagementEventType, extra: Omit<EngagementEvent, "type" | "at_ms"> = {}) => {
      const status = statusRef.current;
      if (status === "disabled") return;
      if (status === "ended" || status === "idle") {
        // Xem tiếp sau khi đã kết thúc phiên (hoặc tạo phiên lỗi mạng) → phiên mới, bắt đầu từ `play`.
        if (type !== "play") return;
        startSession();
      }
      const queue = queueRef.current;
      queue.push({ type, at_ms: Math.max(0, Date.now() - startedAtRef.current), ...extra });
      if (queue.length > MAX_QUEUED_EVENTS) queue.splice(0, queue.length - MAX_QUEUED_EVENTS);
    },
    [startSession]
  );

  /** Gửi hàng đợi theo lô ≤ 200. Chỉ xoá phần đã gửi thành công. */
  const flush = useCallback((): Promise<void> => {
    // Đang gửi dở: trả đúng promise đó để `endSession` chờ lô đang bay rồi mới `end`.
    if (flushPromiseRef.current) return flushPromiseRef.current;
    if (statusRef.current === "idle" && enabled) startSession();
    const sessionId = sessionIdRef.current;
    if (statusRef.current !== "active" || !sessionId) return Promise.resolve();
    const run = async () => {
      try {
        while (queueRef.current.length > 0 && sessionIdRef.current === sessionId) {
          const batch = queueRef.current.slice(0, MAX_EVENTS_PER_BATCH);
          await learningSessionService.sendEvents(sessionId, batch);
          queueRef.current.splice(0, batch.length);
        }
      } catch (error) {
        if (sessionIdRef.current !== sessionId) return;
        if (isSessionEnded(error)) {
          // Phiên đã đóng ở server (vd. end từ beacon tới trước) — bỏ lô, phiên mới khi play lại.
          queueRef.current = [];
          sessionIdRef.current = null;
          setStatus("ended");
        } else if (isTrackingUnavailable(error)) {
          queueRef.current = [];
          sessionIdRef.current = null;
          setStatus("disabled");
        }
        // Lỗi khác (mạng/5xx): giữ nguyên hàng đợi cho nhịp sau.
      }
    };
    // Xoá ref trong `.finally` (microtask) chứ không trong `run`: hàng đợi rỗng thì `run` xong đồng bộ
    // và sẽ xoá ref TRƯỚC khi dòng gán dưới chạy → ref kẹt mãi một promise đã xong.
    const pending: Promise<void> = run().finally(() => {
      if (flushPromiseRef.current === pending) flushPromiseRef.current = null;
    });
    flushPromiseRef.current = pending;
    return pending;
  }, [enabled, setStatus, startSession]);

  /** Rời trang/ẩn tab: không chờ được promise → beacon toàn bộ hàng đợi. */
  const beaconFlush = useCallback(() => {
    const sessionId = sessionIdRef.current;
    if (statusRef.current !== "active" || !sessionId) return;
    while (queueRef.current.length > 0) {
      const batch = queueRef.current.slice(0, MAX_EVENTS_PER_BATCH);
      if (!learningSessionService.beaconEvents(sessionId, batch)) return;
      queueRef.current.splice(0, batch.length);
    }
  }, []);

  const endSession = useCallback(async (): Promise<SessionFeedback | null> => {
    const sessionId = sessionIdRef.current;
    if (statusRef.current !== "active" || !sessionId) return null;
    // Lần 1 có thể chỉ là chờ lô đang bay; lần 2 gửi phần dồn lại trong lúc đó.
    await flush();
    await flush();
    if (sessionIdRef.current !== sessionId) return null;
    sessionIdRef.current = null;
    setStatus("ended");
    try {
      const result = await learningSessionService.end(sessionId);
      if (lessonIdRef.current === lessonId) setFeedback(result);
      return result;
    } catch {
      return null;
    }
  }, [flush, lessonId, setStatus]);

  // ─── Vòng đời theo bài ───────────────────────────────────────────────────
  useEffect(() => {
    lessonIdRef.current = lessonId;
    queueRef.current = [];
    sessionIdRef.current = null;
    createAttemptsRef.current = 0;
    setFeedback(null);
    setStatus(enabled && lessonId ? "idle" : "disabled");
    if (enabled && lessonId) startSession();

    return () => {
      // Đổi bài / rời trang trong app: gửi nốt rồi kết thúc phiên cũ (không chờ, không hiện phản hồi).
      const sessionId = sessionIdRef.current;
      const pending = queueRef.current;
      const wasActive = statusRef.current === "active";
      statusRef.current = "disabled";
      generationRef.current += 1; // `create` còn đang chờ sẽ tự kết thúc phiên mồ côi.
      sessionIdRef.current = null;
      queueRef.current = [];
      if (!wasActive || !sessionId) return;
      // Gửi HẾT hàng đợi theo lô ≤ 200 bằng beacon (sống qua lúc trang đóng). Trình duyệt từ chối
      // xếp hàng beacon (quota ~64 KB) thì phần còn lại đi bằng fetch tuần tự, rồi mới `end`.
      let offset = 0;
      while (offset < pending.length) {
        const batch = pending.slice(offset, offset + MAX_EVENTS_PER_BATCH);
        if (!learningSessionService.beaconEvents(sessionId, batch)) break;
        offset += batch.length;
      }
      const rest = pending.slice(offset);
      const sendRest = async () => {
        for (let i = 0; i < rest.length; i += MAX_EVENTS_PER_BATCH) {
          await learningSessionService.sendEvents(sessionId, rest.slice(i, i + MAX_EVENTS_PER_BATCH));
        }
      };
      void sendRest().catch(() => {}).then(() => learningSessionService.end(sessionId)).catch(() => {});
    };
  }, [enabled, lessonId, setStatus, startSession]);

  // Nhịp gửi lô.
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => void flush(), EVENT_FLUSH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [enabled, flush]);

  // ─── Tab / cửa sổ / rời trang ────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        record("tab_hidden", { position_seconds: media?.currentTime });
        // Mobile có thể giết trang ẩn mà không bắn pagehide — beacon ngay khi ẩn.
        beaconFlush();
      } else {
        record("tab_visible", { position_seconds: media?.currentTime });
      }
    };
    const onBlur = () => record("window_blur", { position_seconds: media?.currentTime });
    const onFocus = () => record("window_focus", { position_seconds: media?.currentTime });
    const onPageHide = () => {
      beaconFlush();
      const sessionId = sessionIdRef.current;
      if (statusRef.current === "active" && sessionId) {
        sessionIdRef.current = null;
        setStatus("ended");
        learningSessionService.endKeepalive(sessionId);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [beaconFlush, enabled, media, record, setStatus]);

  // ─── Media + idle + interaction ──────────────────────────────────────────
  useEffect(() => {
    if (!enabled || !media) return;
    let lastPosition = media.currentTime;
    // Seek trước lần play đầu là resume vị trí cũ (player tự đặt currentTime), không phải hành vi.
    let hasPlayed = false;
    let idle = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    let lastInteractionAt = 0;

    const armIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        // Chỉ tính "ngồi im" khi video đang chạy — dừng video rồi đi đâu đó đã có `pause`.
        if (media.paused || media.ended) return;
        idle = true;
        record("idle_start", { position_seconds: media.currentTime });
      }, IDLE_THRESHOLD_MS);
    };

    const onActivity = () => {
      const now = Date.now();
      if (idle) {
        idle = false;
        record("idle_end", { position_seconds: media.currentTime });
      }
      if (now - lastInteractionAt >= INTERACTION_THROTTLE_MS) {
        lastInteractionAt = now;
        record("interaction", { position_seconds: media.currentTime });
      }
      armIdleTimer();
    };

    const onPlay = () => {
      hasPlayed = true;
      record("play", { position_seconds: media.currentTime });
      armIdleTimer();
    };
    const onPause = () => {
      if (media.ended) return; // `ended` lo phần kết thúc, không đếm là một lần dừng.
      record("pause", { position_seconds: media.currentTime });
    };
    const onTimeUpdate = () => {
      if (!media.seeking) lastPosition = media.currentTime;
    };
    const onSeeking = () => {
      const to = media.currentTime;
      const from = lastPosition;
      lastPosition = to;
      if (!hasPlayed || Math.abs(to - from) < MIN_SEEK_DELTA_SECONDS) return;
      record("seek", { from_seconds: from, to_seconds: to });
    };
    const onRateChange = () => record("rate_change", { rate: media.playbackRate, position_seconds: media.currentTime });
    const onEnded = () => void endSession();

    media.addEventListener("play", onPlay);
    media.addEventListener("pause", onPause);
    media.addEventListener("timeupdate", onTimeUpdate);
    media.addEventListener("seeking", onSeeking);
    media.addEventListener("ratechange", onRateChange);
    media.addEventListener("ended", onEnded);
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true, capture: true }));

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      media.removeEventListener("play", onPlay);
      media.removeEventListener("pause", onPause);
      media.removeEventListener("timeupdate", onTimeUpdate);
      media.removeEventListener("seeking", onSeeking);
      media.removeEventListener("ratechange", onRateChange);
      media.removeEventListener("ended", onEnded);
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity, { capture: true }));
    };
  }, [enabled, endSession, media, record]);

  const dismissFeedback = useCallback(() => setFeedback(null), []);

  return { bindMedia: setMedia, endSession, feedback, dismissFeedback, isActive };
}
