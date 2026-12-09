"use client";

import { useEffect, useRef } from "react";

/** Chờ giáo viên phản hồi yêu cầu chia sẻ màn hình tối đa bao lâu trước khi tự huỷ. */
export const SHARE_REQUEST_TIMEOUT_MS = 60_000;

export type ShareRequestExpiry = "timeout" | "approver-left";

/**
 * Yêu cầu xin chia sẻ màn hình không được treo mãi: hết `SHARE_REQUEST_TIMEOUT_MS` thì hết hạn, và hết hạn ngay khi người duyệt
 * (giáo viên/người điều hành) không còn trong phòng. `onExpire` luôn là bản mới nhất nên cha re-render không đặt lại bộ đếm.
 */
export function useShareRequestExpiry({
  pending,
  approverInRoom,
  onExpire,
}: {
  pending: boolean;
  approverInRoom: boolean;
  onExpire: (reason: ShareRequestExpiry) => void;
}) {
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => onExpireRef.current("timeout"), SHARE_REQUEST_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (pending && !approverInRoom) onExpireRef.current("approver-left");
  }, [pending, approverInRoom]);
}
