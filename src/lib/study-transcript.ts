import { parseVtt } from "@/lib/vtt-parser";
import {
  studyAssistService,
  type StudyScope,
  type StudySegment,
} from "@/services/study-assist.service";
import { videoUploadService } from "@/services/video-upload.service";

export function transcriptVtt(segments: StudySegment[]): string {
  const stamp = (s: number) => {
    const ms = Math.round(s * 1000);
    return `${String(Math.floor(ms / 3600000)).padStart(2, "0")}:${String(Math.floor(ms / 60000) % 60).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
  };
  return (
    "WEBVTT\n\n" +
    segments
      .map(
        (s, i) =>
          `${i + 1}\n${stamp(s.start)} --> ${stamp(s.end)}\n${s.text.replace(/-->/g, "→")}\n`
      )
      .join("\n")
  );
}

export async function uploadStudyTranscript(lessonId: string, file: File): Promise<string> {
  const init = await videoUploadService.initUpload({
    resource_id: lessonId,
    resource_type: "lesson_subtitle",
    original_file_name: file.name,
    content_type: "text/vtt",
    file_size: file.size,
    chunk_size: file.size,
  });
  const [part] = await videoUploadService.getPresignedUrls({
    upload_id: init.upload_id,
    chunk_numbers: [1],
  });
  const response = await fetch(part.url, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": "text/vtt" },
  });
  const etag = response.headers.get("etag");
  if (!response.ok || !etag) throw new Error("Upload transcript failed");
  await videoUploadService.chunkComplete({
    upload_id: init.upload_id,
    chunk_number: 1,
    etag: etag.replaceAll('"', ""),
    size: file.size,
  });
  const complete = await videoUploadService.completeUpload(init.upload_id);
  if (!complete?.url) throw new Error("No transcript URL");
  return complete.url;
}

export async function readTranscript(file: File): Promise<StudySegment[]> {
  if (file.size > 5 * 1024 * 1024) throw new Error("Bản chép lời tối đa 5 MB.");
  let source = await file.text();
  if (file.name.toLowerCase().endsWith(".srt"))
    source = "WEBVTT\n\n" + source.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return parseVtt(source).map(({ start, end, text }) => ({ start, end, text }));
}

/** WAV chunks remain < 1 MB. Long videos reuse the existing small-body API without increasing its global upload limit. */
export function pcmWav(buffer: AudioBuffer, start: number, end: number): Blob {
  const first = Math.floor(start * buffer.sampleRate),
    last = Math.min(buffer.length, Math.floor(end * buffer.sampleRate));
  const length = Math.max(0, last - first);
  const bytes = new ArrayBuffer(44 + length * 2),
    view = new DataView(bytes);
  const write = (offset: number, text: string) =>
    [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, length * 2, true);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i)
  );
  for (let i = 0; i < length; i++) {
    const sample = Math.max(
      -1,
      Math.min(1, channels.reduce((sum, c) => sum + c[first + i], 0) / channels.length)
    );
    view.setInt16(44 + i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}

export async function transcribeMediaFile(
  scope: StudyScope,
  file: File,
  progress: (percent: number) => void,
  signal: AbortSignal
): Promise<StudySegment[]> {
  if (file.size > 100 * 1024 * 1024)
    throw new Error(
      "Tệp tối đa 100 MB. Với video lớn hơn, hãy trích âm thanh hoặc nhập bản chép lời VTT."
    );
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration > 7200) throw new Error("Bài giảng tối đa 2 giờ mỗi lần chép lời.");
    const segments: StudySegment[] = [];
    for (let start = 0; start < buffer.duration; start += 20) {
      signal.throwIfAborted();
      const requestAt = performance.now();
      const chunk = pcmWav(buffer, start, Math.min(start + 20, buffer.duration));
      const result = await studyAssistService.transcribe(scope, chunk, signal);
      const wait = Math.max(0, 1100 - (performance.now() - requestAt));
      if (wait)
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            signal.removeEventListener("abort", abort);
            resolve();
          }, wait);
          const abort = () => {
            clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
          };
          signal.addEventListener("abort", abort, { once: true });
        });
      segments.push(...result.map((s) => ({ ...s, start: s.start + start, end: s.end + start })));
      progress(Math.min(100, Math.round(((start + 20) / buffer.duration) * 100)));
    }
    return segments;
  } finally {
    await context.close();
  }
}
