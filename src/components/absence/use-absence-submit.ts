"use client";

/**
 * Luồng gửi đơn xin phép vắng dùng chung cho học sinh và phụ huynh: xem trước (`preview`) để biết cảnh báo nghỉ nhiều; có
 * cảnh báo thì mở hộp xác nhận, xác nhận xong mới gửi kèm `confirm_warnings: true`. Cảnh báo không bao giờ chặn gửi.
 * Backend vẫn tự kiểm lại: dữ liệu đổi giữa lúc xem trước và lúc gửi thì trả 409 ERR_ABSENCE_CONFIRM_REQUIRED kèm thống kê
 * mới, luồng này mở lại hộp xác nhận với thống kê đó.
 */

import { useState } from "react";
import {
  absenceStatsFromError,
  type AbsencePreview,
  type AbsenceRequest,
  type AbsenceStats,
  type CreateAbsenceBody,
} from "@/services/absence-request.service";

interface Options {
  preview: (sessionId: string) => Promise<AbsencePreview>;
  create: (body: CreateAbsenceBody) => Promise<AbsenceRequest>;
  onCreated?: (created: AbsenceRequest) => void;
}

export function useAbsenceSubmit({ preview, create, onCreated }: Options) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState<{ body: CreateAbsenceBody; stats: AbsenceStats } | null>(null);

  const send = async (body: CreateAbsenceBody) => {
    try {
      const created = await create(body);
      setPending(null);
      onCreated?.(created);
    } catch (e) {
      const stats = absenceStatsFromError(e);
      if (stats) {
        setPending({ body, stats });
        return;
      }
      setPending(null);
      setError(e);
    }
  };

  const submit = async (body: CreateAbsenceBody) => {
    setError(null);
    setChecking(true);
    try {
      const p = await preview(body.session_id);
      if (p.absence_stats.warnings.length > 0) {
        setPending({ body, stats: p.absence_stats });
        return;
      }
      await send({ ...body, confirm_warnings: false });
    } catch (e) {
      setError(e);
    } finally {
      setChecking(false);
    }
  };

  const confirm = async () => {
    if (!pending) return;
    await send({ ...pending.body, confirm_warnings: true });
  };

  return {
    submit,
    confirm,
    dismiss: () => setPending(null),
    /** Thống kê đang chờ xác nhận (null = không mở hộp xác nhận). */
    warningStats: pending?.stats ?? null,
    checking,
    error,
  };
}
