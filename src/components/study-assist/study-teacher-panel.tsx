"use client";
import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, Mic, Sparkles, Square, Upload, X } from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { useStudyMicrophone } from "@/hooks/use-study-microphone";
import { readTranscript, transcriptVtt, transcribeMediaFile } from "@/lib/study-transcript";
import { studyTimestamp } from "@/lib/study-assist";
import { loadStudyMaterials, relevantStudyMaterials } from "@/lib/study-materials";
import {
  studyAssistService,
  type StudyPoolInfo,
  type StudyReport,
  type StudyScope,
  type StudySegment,
} from "@/services/study-assist.service";
import { StudyReportDashboard } from "./study-report-dashboard";
import { Label } from "@/components/ui/label";
import { RoomAiNotesToggle } from "./room-ai-notes-toggle";

/** Backend cắt báo cáo ở 1000 học viên (study-assist/report, cờ `truncated`). */
const STUDY_REPORT_TRUNCATED_NOTICE = "Chỉ hiển thị 1.000 học viên đầu tiên.";

export function StudyTeacherPanel({
  scope,
  live = false,
  onTranscriptReady,
  participantNames = {},
  startedAt,
  micTrack,
  micMuted = false,
  serverNotesOn = false,
  roomName,
  onRecordingChange,
}: {
  scope: StudyScope;
  live?: boolean;
  onTranscriptReady?: (file: File) => Promise<void>;
  participantNames?: Record<string, string>;
  startedAt?: string | null;
  /** The teacher's open LiveKit microphone track; the AI mic clones it instead of asking permission again. */
  micTrack?: MediaStreamTrack | null;
  micMuted?: boolean;
  /** Room-wide server note-taking is on: the browser mic pauses so the lesson is not transcribed twice. */
  serverNotesOn?: boolean;
  /** LiveKit room name; enables the room-wide AI notes switch. */
  roomName?: string;
  onRecordingChange?: (recording: boolean) => void;
}) {
  const [open, setOpen] = useState(!live);
  const [segments, setSegments] = useState<StudySegment[]>([]);
  const [text, setText] = useState("");
  const [materials, setMaterials] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pool, setPool] = useState<StudyPoolInfo | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingContext, setSyncingContext] = useState(false);
  const [syncedCount, setSyncedCount] = useState(0);
  const [reports, setReports] = useState<StudyReport[]>([]);
  const [reportTruncated, setReportTruncated] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const transcriptInputRef = useRef<HTMLInputElement>(null);
  const materialsInputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const source = useRef(segments);
  source.current = segments;
  const materialsRef = useRef(materials);
  materialsRef.current = materials;
  const lastGenerated = useRef<number | null>(null);
  const resolvedLessonId = useRef<string | null>(scope.lesson_id ?? null);
  const generating = useRef(false);

  const syncLectureContext = async (
    incomingSegments: StudySegment[],
    incomingMaterials = materialsRef.current,
    append = true
  ) => {
    if (!incomingSegments.length && !incomingMaterials.trim()) return;
    setSyncingContext(true);
    try {
      const info = await studyAssistService.syncContext(
        scope,
        incomingSegments,
        incomingMaterials,
        append
      );
      if (mounted.current) setSyncedCount(info.segment_count);
    } catch {
      /* đồng bộ nền không làm gián đoạn mic hay thao tác giáo viên */
    } finally {
      if (mounted.current) setSyncingContext(false);
    }
  };

  const microphone = useStudyMicrophone(
    scope,
    (incoming) => {
      if (lastGenerated.current === null && incoming.length > 0) {
        lastGenerated.current = incoming[0].start;
      }
      setSegments((s) => [...s, ...incoming].slice(-1000));
      void syncLectureContext(incoming, materialsRef.current, true);
    },
    startedAt,
    { track: micTrack, paused: micMuted || serverNotesOn }
  );
  useEffect(() => {
    onRecordingChange?.(microphone.recording && !microphone.paused);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [microphone.recording, microphone.paused]);
  // Mặc định: giáo viên bật mic trong lớp là AI nghe và chép lời luôn, không cần bật riêng mic AI. Chỉ dùng track
  // LiveKit đang mở (không xin quyền mic riêng). Giáo viên bấm "Dừng" thì tôn trọng tới khi tự bật lại; lỗi chép lời
  // thì thử lại ở lần bật mic sau (tắt rồi bật mic) hoặc khi LiveKit đổi track, không lặp liên tục.
  const userStoppedMic = useRef(false);
  const autoStartedTrack = useRef<MediaStreamTrack | null>(null);
  useEffect(() => {
    if (micMuted) autoStartedTrack.current = null;
  }, [micMuted]);
  useEffect(() => {
    if (!live || !micTrack || micMuted || serverNotesOn) return;
    if (microphone.recording || userStoppedMic.current) return;
    if (micTrack.readyState !== "live" || autoStartedTrack.current === micTrack) return;
    autoStartedTrack.current = micTrack;
    void microphone.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, micTrack, micMuted, serverNotesOn, microphone.recording]);
  useEffect(() => {
    mounted.current = true;
    if (live && !resolvedLessonId.current) {
      void studyAssistService
        .status(scope)
        .then((status) => {
          if (mounted.current && status.lesson_id) {
            resolvedLessonId.current = status.lesson_id;
          }
        })
        .catch(() => {});
    }
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, scope.lesson_id, scope.session_id]);
  const generate = async (automatic = false) => {
    if (generating.current) return;
    let input = source.current;
    if (text.trim())
      input = [
        ...input,
        { start: input.at(-1)?.end ?? 0, end: (input.at(-1)?.end ?? 0) + 180, text: text.trim() },
      ];
    if (live && input.length) {
      const end = input.at(-1)!.end;
      input = input.filter((s) => s.end > end - 180);
    }
    // Preserve source intervals while staying inside the model's context budget.
    let length = 0;
    input = input
      .slice()
      .reverse()
      .filter((s) => {
        length += s.text.length;
        return length <= 11000;
      })
      .reverse();
    if (!input.length) {
      if (!automatic) setError("Nhập lời giảng hoặc thêm bản chép lời trước khi tạo câu hỏi.");
      return;
    }
    generating.current = true;
    setBusy(true);
    setError("");
    const abort = new AbortController();
    controller.current = abort;
    try {
      let docs = materials;
      try {
        const loaded = await loadStudyMaterials(scope, materials, resolvedLessonId.current);
        docs = loaded.text;
        if (loaded.missing && mounted.current)
          setError(
            "Một số học liệu chưa đọc được. Câu hỏi dùng bản chép lời và phần học liệu đã đọc."
          );
      } catch {
        if (mounted.current)
          setError("Chưa lấy được học liệu đính kèm; đợt này dùng nội dung đã nhập.");
      }
      const result = await studyAssistService.generate(
        scope,
        input,
        relevantStudyMaterials(docs, input),
        live ? 3 : 5,
        abort.signal
      );
      if (mounted.current) {
        setPool(result);
        lastGenerated.current = input.at(-1)?.end ?? 0;
      }
    } catch {
      if (mounted.current && !abort.signal.aborted)
        setError("Chưa tạo được quiz từ Viettel AI. Kiểm tra kết nối và thử lại.");
    } finally {
      generating.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const generateRef = useRef(generate);
  generateRef.current = generate;
  useEffect(() => {
    if (!live || !microphone.recording) return;
    const timer = setInterval(() => {
      const end = source.current.at(-1)?.end ?? 0;
      const baseline = lastGenerated.current;
      if (baseline !== null && end - baseline >= 180) void generateRef.current(true);
    }, 10000);
    return () => clearInterval(timer);
  }, [live, microphone.recording]);
  const loadFile = async (file: File) => {
    setError("");
    setProgress(0);
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const result = /\.(vtt|srt)$/i.test(file.name)
        ? await readTranscript(file)
        : await transcribeMediaFile(
            scope,
            file,
            (p) => {
              if (mounted.current) setProgress(p);
            },
            abort.signal
          );
      if (mounted.current) {
        setSegments(result);
        setText("");
        setSaved(false);
        void syncLectureContext(result, materialsRef.current, false);
      }
    } catch (e) {
      if (mounted.current && !abort.signal.aborted)
        setError(
          e instanceof Error && e.message.includes("Tệp")
            ? e.message
            : "Chưa chép lời được tệp. Có thể nhập VTT/SRT hoặc thử tệp âm thanh; dịch vụ chép lời cần đang chạy."
        );
    } finally {
      if (mounted.current) {
        setBusy(false);
        setProgress(null);
      }
    }
  };
  const refreshReport = async () => {
    setReportBusy(true);
    setError("");
    try {
      const { reports: rows, truncated } = await studyAssistService.report(scope);
      if (mounted.current) {
        setReports(rows);
        setReportTruncated(truncated);
      }
    } catch {
      if (mounted.current) setError("Chưa tải được báo cáo. Vui lòng thử lại.");
    } finally {
      if (mounted.current) setReportBusy(false);
    }
  };
  const reportScopeId = scope.lesson_id ?? scope.session_id;
  useEffect(() => {
    if (!open) return;
    let disposed = false;
    void studyAssistService
      .report(scope)
      .then(({ reports: rows, truncated }) => {
        if (!disposed) {
          setReports(rows);
          setReportTruncated(truncated);
        }
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reportScopeId]);
  const download = () => {
    const file = new File([transcriptVtt(segments)], "bai-giang.vtt", { type: "text/vtt" });
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const saveTranscript = async () => {
    if (!onTranscriptReady) return;
    setSaving(true);
    setError("");
    try {
      await onTranscriptReady(
        new File([transcriptVtt(segments)], "bai-giang.vtt", { type: "text/vtt" })
      );
      if (mounted.current) setSaved(true);
    } catch {
      if (mounted.current)
        setError(
          "Chưa lưu được phụ đề. Bản chép lời vẫn còn ở đây; bạn có thể tải VTT và thử lại."
        );
    } finally {
      if (mounted.current) setSaving(false);
    }
  };
  const exportReport = () => {
    const blob = new Blob(
      [JSON.stringify({ generated_at: new Date().toISOString(), scope, reports }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ket-qua-on-tap.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const button = "h-auto min-h-10 gap-2 rounded-xl px-3 py-2 text-sm";
  return (
    <section
      aria-label="Trợ giảng AI"
      className="overflow-hidden rounded-2xl border border-border/70 bg-card text-foreground shadow-sm"
    >
      <Button
        type="button"
        variant="ghost"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="h-auto w-full justify-start gap-3 whitespace-normal rounded-none bg-gradient-to-r from-primary/5 to-transparent p-5 text-left font-normal text-[inherit] active:scale-100"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-primary/10 bg-primary/10 text-primary">
          <Sparkles size={21} />
        </span>
        <span className="flex-1">
          <strong className="block">Trợ giảng AI</strong>
          <span className="text-sm text-muted-foreground">
            Chép lời, tóm tắt và câu hỏi từ bài giảng
          </span>
        </span>
        {open ? <X size={18} /> : <FileText size={18} />}
      </Button>
      {open && (
        <div className="space-y-5 border-t border-border/60 p-4 sm:p-5">
          {live && roomName && <RoomAiNotesToggle roomName={roomName} enabledFromRoom={serverNotesOn} />}
          {live && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (microphone.recording) {
                    userStoppedMic.current = true;
                    microphone.stop();
                  } else {
                    userStoppedMic.current = false;
                    void microphone.start();
                  }
                }}
                className={button}
              >
                {microphone.recording ? <Square size={16} /> : <Mic size={16} />}
                {microphone.recording ? "Dừng AI chép lời" : "Bật AI chép lời"}
              </Button>
              <p className="text-sm text-muted-foreground">
                {microphone.recording
                  ? microphone.paused
                    ? serverNotesOn
                      ? "AI máy chủ đang ghi chép cả lớp nên AI trên trình duyệt tạm nghỉ."
                      : "Mic trong lớp đang tắt nên AI tạm dừng và tự nghe lại khi bạn bật mic."
                    : "AI đang nghe mic của bạn trong lớp để chép lời (PhoWhisper). Câu hỏi được tạo nền mỗi 3 phút."
                  : userStoppedMic.current
                    ? "Bạn đã dừng AI chép lời. Bấm nút trên để AI nghe lại."
                    : "AI tự nghe và chép lời khi bạn bật mic trong lớp. Chỉ âm thanh của giáo viên được gửi đi."}
              </p>
              {microphone.error && (
                <p role="alert" className="text-sm text-red-600">
                  {microphone.error}
                </p>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy || microphone.recording}
              onClick={() => transcriptInputRef.current?.click()}
              className={button}
            >
              <Upload size={16} />
              {progress !== null ? `Đang chép lời ${progress}%` : "Nhập video, audio hoặc VTT/SRT"}
            </Button>
            {/* eslint-disable-next-line react/forbid-elements -- input file ẩn, được nút "Nhập video, audio hoặc VTT/SRT" mở */}
            <input
              ref={transcriptInputRef}
              disabled={busy || microphone.recording}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              accept="audio/*,video/*,.vtt,.srt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void loadFile(file);
              }}
            />
            {segments.length > 0 && (
              <Button type="button" variant="outline" disabled={busy} onClick={download} className={button}>
                <Download size={16} />
                Tải bản chép lời VTT
              </Button>
            )}
          </div>
          {progress !== null && (
            <Button type="button" variant="outline" onClick={() => controller.current?.abort()} className={button}>
              Huỷ chép lời
            </Button>
          )}
          {!live && segments.length > 0 && onTranscriptReady && (
            <Button
              type="button"
              variant="outline"
              disabled={saving || saved}
              onClick={() => void saveTranscript()}
              className={button}
            >
              {saving && <Loader2 size={16} className="animate-spin" />}
              {saved ? "Đã lưu phụ đề cho học sinh" : "Lưu bản chép lời vào bài học"}
            </Button>
          )}
          <div>
            <Button
              type="button"
              variant="outline"
              onClick={() => materialsInputRef.current?.click()}
              className={button}
            >
              <Upload size={16} />
              Thêm nội dung học liệu
            </Button>
            {/* eslint-disable-next-line react/forbid-elements -- input file ẩn, được nút "Thêm nội dung học liệu" mở */}
            <input
              ref={materialsInputRef}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              accept=".pdf,.docx,.pptx,.txt,.md"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) {
                  void studyAssistService
                    .document(scope, file)
                    .then((doc) => setMaterials((s) => (s + "\n" + doc.text).slice(-11000)))
                    .catch(() =>
                      setError(
                        "Chưa đọc được học liệu. Hỗ trợ PDF có văn bản, DOCX, PPTX, TXT, MD tối đa 3 MB."
                      )
                    );
                }
              }}
            />
          </div>
          {segments.length > 0 && (
            <p role="status" className="text-sm text-muted-foreground">
              Đã nhận {segments.length} đoạn · đến {studyTimestamp(segments.at(-1)?.end ?? 0)}. Hãy
              kiểm tra thuật ngữ trong bản chép lời.
            </p>
          )}
          <Label className="block space-y-2">
            <span className="text-sm font-medium">
              {live ? "Lời giảng bổ sung" : "Nội dung bài giảng bổ sung"}
            </span>
            <Textarea
              value={text}
              maxLength={11000}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="Nhập nội dung kiến thức để tạo câu hỏi…"
              className="min-h-0 resize-y rounded-xl border-border/70 bg-muted/20 p-3 text-sm leading-relaxed"
            />
          </Label>
          <Label className="block space-y-2">
            <span className="text-sm font-medium">Nội dung học liệu liên quan</span>
            <Textarea
              value={materials}
              maxLength={11000}
              onChange={(e) => setMaterials(e.target.value)}
              rows={3}
              placeholder="Dán nội dung slide, tài liệu hoặc định nghĩa cần đối chiếu…"
              className="min-h-0 resize-y rounded-xl border-border/70 bg-muted/20 p-3 text-sm leading-relaxed"
            />
          </Label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy || progress !== null}
              onClick={() => void generate()}
              className={button}
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {live ? "Chuẩn bị pool 3 câu hỏi" : "Tạo 5 câu ôn tập"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={syncingContext || (!segments.length && !text.trim() && !materials.trim())}
              onClick={() => {
                const extra: StudySegment[] = text.trim()
                  ? [
                      ...segments,
                      {
                        start: segments.at(-1)?.end ?? 0,
                        end: (segments.at(-1)?.end ?? 0) + 60,
                        text: text.trim(),
                      },
                    ]
                  : segments;
                void syncLectureContext(extra, materials, false);
              }}
              className={button}
            >
              {syncingContext && <Loader2 size={16} className="animate-spin" />}
              Cập nhật cho AI hỏi đáp
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={reportBusy}
              onClick={() => void refreshReport()}
              className={button}
            >
              {reportBusy && <Loader2 size={16} className="animate-spin" />}Xem kết quả quiz
            </Button>
          </div>
          {syncedCount > 0 && (
            <p role="status" className="text-xs text-emerald-700">
              Đã đồng bộ {syncedCount} đoạn lời giảng cho khung Hỏi AI của học sinh.
            </p>
          )}
          {pool && (
            <div className="rounded-xl border border-primary/15 bg-primary/5 p-4 text-sm text-foreground">
              <p className="font-semibold">
                {pool.is_teachable
                  ? `Đã sẵn sàng ${pool.count} câu hỏi`
                  : "Đoạn này chưa đủ kiến thức để tạo quiz"}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {pool.summary.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {reports.length > 0 && (
            <div className="space-y-4 border-t pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Tổng quan nhịp học của lớp</h3>
                <Button type="button" variant="outline" onClick={exportReport} className={button}>
                  <Download size={16} />
                  Xuất kết quả
                </Button>
              </div>
              {reportTruncated && (
                <p role="note" className="text-sm text-muted-foreground">
                  {STUDY_REPORT_TRUNCATED_NOTICE}
                </p>
              )}
              <StudyReportDashboard
                reports={reports}
                compact={live}
                participantNames={participantNames}
                scope={scope}
              />
            </div>
          )}
          <p className="text-sm leading-relaxed text-muted-foreground">
            {live
              ? "Pool dùng chung cả lớp trong 20 phút, ưu tiên câu từ 5 phút gần nhất. Mỗi học sinh nhận tối đa một quiz mỗi 5 phút."
              : "Tải VTT và lưu vào mục phụ đề bài học để học sinh có thể tổng kết và ôn tập theo mốc video."}{" "}
            Quiz dùng để hỗ trợ học tập, không tự động trừ điểm chính thức.
          </p>
        </div>
      )}
    </section>
  );
}
