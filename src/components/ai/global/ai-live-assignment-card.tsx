"use client";

import { useRef, useState } from "react";
import { CircleHelp, ClipboardCheck, Check, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { showSuccess } from "@/lib/toast-helpers";
import { CARD, CardNote, FALLBACK_LABELS, isDefiniteFailure, type ActionCardProps } from "./ai-action-card-parts";
import {
  describeLiveAssignment,
  liveAssignmentErrorMessage,
  publishLiveAssignmentDraft,
} from "./ai-live-assignment-executor";
import { useLiveAssignmentPublished } from "./ai-live-assignment-publish-context";

/**
 * Thẻ "Giao bài tập" trong phòng live: AI chỉ soạn nháp, bài chỉ được tạo và gửi tới học sinh khi giáo viên bấm "Giao ngay".
 * Giao xong báo cho phòng qua `LiveAssignmentPublishProvider` (học sinh nhận thông báo, bảng bài tập tự làm mới).
 */
export function LiveAssignmentActionCard({ action, status, onStatus }: ActionCardProps) {
  const onPublished = useLiveAssignmentPublished();
  const summary = describeLiveAssignment(action);
  const label = action.label || FALLBACK_LABELS.create_live_assignment;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  const run = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    // Giữ chỗ "đang xử lý" xuống bộ nhớ trước khi gọi API: tải lại trang / tab khác không giao lần hai.
    if (onStatus("sending") === false) {
      inFlight.current = false;
      return;
    }
    setBusy(true);
    setError("");
    try {
      const published = await publishLiveAssignmentDraft(action);
      onStatus("sent");
      showSuccess("Đã giao bài tập");
      onPublished?.({ assignmentId: published.id, title: published.title || summary.title });
    } catch (err) {
      if (isDefiniteFailure(err)) {
        onStatus("pending");
        setError(liveAssignmentErrorMessage(err));
      } else {
        // Không nhận được câu trả lời: máy chủ có thể đã giao. Giữ "sending" để không giao trùng.
        setError("Chưa rõ bài đã được giao hay chưa. Hãy kiểm tra trong bảng bài tập trước khi thử lại.");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (status === "sending" && !busy) {
    return (
      <CardNote icon={<CircleHelp className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}>
        Có thể đã giao — hãy kiểm tra bảng bài tập · {label}
      </CardNote>
    );
  }
  if (status === "sent") {
    return (
      <CardNote icon={<Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />}>
        Đã giao bài tập · {summary.title}
      </CardNote>
    );
  }
  if (status === "dismissed") {
    return (
      <li className={CARD}>
        <p className="text-xs text-muted-foreground">Đã bỏ đề xuất · {label}</p>
      </li>
    );
  }

  const { verification } = summary;
  return (
    <li className={CARD}>
      <div className="flex flex-wrap items-center gap-2">
        <ClipboardCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">{summary.title}</p>
      </div>
      {summary.lines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-sm text-foreground">
          {summary.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {verification && (
        <p
          className={`mt-1.5 flex items-center gap-1.5 text-xs ${verification.tone === "ok" ? "text-emerald-600" : "text-amber-600"}`}
        >
          {verification.tone === "ok" ? (
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          {verification.text}
        </p>
      )}
      <p className="mt-1 text-xs text-muted-foreground">Trợ lý chỉ soạn nháp. Bài chỉ tới học sinh khi bạn bấm giao.</p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onStatus("dismissed")}>
          Bỏ qua
        </Button>
        <Button type="button" size="sm" disabled={busy} onClick={() => void run()}>
          {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          {busy ? "Đang giao…" : "Giao ngay"}
        </Button>
      </div>
    </li>
  );
}
