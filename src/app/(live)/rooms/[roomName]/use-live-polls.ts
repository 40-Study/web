"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getErrorMessage } from "@/lib/error-messages";
import { mergePoll, type LivePollPacket } from "@/lib/live-poll";
import { livePollService, type CreateLivePollInput, type LivePoll } from "@/services/live-poll.service";

export interface UseLivePollsOptions {
  sessionId: string;
}

/**
 * Câu hỏi nhanh của phòng. DB (REST) là nguồn sự thật: tải khi vào phòng (người vào muộn thấy câu đang mở) và khi tab hiện
 * lại; gói `live_poll` từ máy chủ chỉ làm cập nhật tức thời. Thao tác của giáo viên/học viên gộp kết quả REST vào cùng
 * danh sách nên không phụ thuộc gói có tới hay không.
 */
export function useLivePolls({ sessionId }: UseLivePollsOptions) {
  const [polls, setPolls] = useState<LivePoll[]>([]);
  const [votingId, setVotingId] = useState<string | null>(null);
  /** Mốc phát của gói mới nhất đã áp dụng cho từng câu hỏi; gói cũ hơn bị bỏ. */
  const lastPacketTs = useRef(new Map<string, number>());

  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (!sessionId) return;
      try {
        const fresh = await livePollService.list(sessionId, signal);
        if (signal?.aborted) return;
        setPolls((prev) => fresh.reduce((acc, p) => mergePoll(acc, p), prev));
      } catch {
        // Không có câu hỏi nhanh nào (hoặc mạng chập chờn) không được làm phiền người dùng; gói data vẫn cập nhật.
      }
    },
    [sessionId]
  );

  useEffect(() => {
    const controller = new AbortController();
    setPolls([]);
    lastPacketTs.current.clear();
    void refresh(controller.signal);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const handlePacket = useCallback((packet: LivePollPacket) => {
    if (packet.poll.session_id && packet.poll.session_id !== sessionId) return;
    const last = lastPacketTs.current.get(packet.poll.id) ?? 0;
    if (packet.timestamp < last) return;
    lastPacketTs.current.set(packet.poll.id, packet.timestamp);
    setPolls((prev) => mergePoll(prev, packet.poll));
  }, [sessionId]);

  const apply = useCallback((poll: LivePoll) => setPolls((prev) => mergePoll(prev, poll)), []);

  /** Chạy một thao tác REST, gộp kết quả; lỗi hiện toast tiếng Việt của máy chủ. Trả true khi thành công. */
  const run = useCallback(
    async (action: () => Promise<LivePoll>, fallback: string): Promise<boolean> => {
      try {
        apply(await action());
        return true;
      } catch (error) {
        toast.error(getErrorMessage(error, fallback));
        void refresh();
        return false;
      }
    },
    [apply, refresh]
  );

  const create = useCallback((input: CreateLivePollInput) => run(() => livePollService.create(sessionId, input), "Không đăng được câu hỏi."), [run, sessionId]);
  const close = useCallback((pollId: string) => run(() => livePollService.close(sessionId, pollId), "Không đóng được câu hỏi."), [run, sessionId]);
  const reveal = useCallback((pollId: string) => run(() => livePollService.reveal(sessionId, pollId), "Không công bố được kết quả."), [run, sessionId]);
  const setCorrect = useCallback(
    (pollId: string, option: number | null) => run(() => livePollService.setCorrect(sessionId, pollId, option), "Không đánh dấu được đáp án."),
    [run, sessionId]
  );

  /** Học viên chọn (hoặc đổi) đáp án: hiện lựa chọn ngay, máy chủ từ chối thì tải lại để về đúng trạng thái. */
  const vote = useCallback(
    async (pollId: string, optionIndex: number) => {
      const before = polls.find((p) => p.id === pollId)?.my_option;
      setVotingId(pollId);
      setPolls((prev) => prev.map((p) => (p.id === pollId ? { ...p, my_option: optionIndex } : p)));
      const ok = await run(() => livePollService.vote(sessionId, pollId, optionIndex), "Không gửi được lựa chọn của bạn.");
      if (!ok) setPolls((prev) => prev.map((p) => (p.id === pollId ? { ...p, my_option: before } : p)));
      setVotingId(null);
    },
    [polls, run, sessionId]
  );

  return { polls, votingId, handlePacket, refresh, create, close, reveal, setCorrect, vote };
}
