"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RotateCw, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClassSelectField } from "@/components/schedule/class-select-field";
import { useMyClasses } from "@/hooks/queries/use-classes";
import { useStartClassNow } from "@/hooks/queries/use-start-class-now";
import { ApiError } from "@/lib/errors";
import {
  START_NOW_DEFAULT_DURATION,
  START_NOW_DURATIONS,
  START_NOW_TOPIC_MAX,
  classIdFromPathname,
  pickDefaultClassId,
  readLastStartedClassId,
  rememberStartedClassId,
  roomNotOpenSessionId,
  startableClasses,
  startClassNowErrorMessage,
  startedRoomHref,
} from "@/lib/start-class-now";

export interface StartClassNowFormProps {
  /** Đứng trong trang một lớp: bỏ bước chọn lớp. */
  fixedClassId?: string;
  fixedClassName?: string;
  onCancel: () => void;
  /** Báo đang gửi / đang chuyển vào phòng để hộp thoại không đóng giữa chừng. */
  onBusyChange: (busy: boolean) => void;
}

/**
 * Nội dung hộp thoại "Dạy ngay": chọn lớp (điền sẵn), thời lượng, chủ đề tuỳ chọn, rồi tạo buổi bắt đầu từ bây giờ và vào
 * thẳng phòng. Chỉ được dựng khi hộp thoại mở nên không gọi API/hook dữ liệu trước đó, và mỗi lần mở là một lần dạy mới.
 */
export function StartClassNowForm({ fixedClassId, fixedClassName, onCancel, onBusyChange }: StartClassNowFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const start = useStartClassNow();
  const { data: myClasses } = useMyClasses({ enabled: !fixedClassId });
  const classes = useMemo(() => startableClasses(myClasses ?? []), [myClasses]);
  const [pickedClassId, setPickedClassId] = useState("");
  const [duration, setDuration] = useState(String(START_NOW_DEFAULT_DURATION));
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Buổi đã tạo nhưng phòng chưa mở (503 ERR_ROOM_NOT_OPEN kèm session_id): lần bấm sau là "Thử mở lại" đúng buổi này của đúng
  // lớp này, không tạo buổi mới.
  const [pending, setPending] = useState<{ classId: string; sessionId: string } | null>(null);
  // Giữ trạng thái bận tới khi trang phòng tải xong để không bấm lần hai trong lúc chuyển trang.
  const [redirecting, setRedirecting] = useState(false);
  const submitting = useRef(false);

  const classId = fixedClassId ?? pickedClassId;
  const busy = start.isPending || redirecting;
  const retrySessionId = pending && pending.classId === classId ? pending.sessionId : null;

  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  // Chọn lớp gợi ý khi danh sách lớp về.
  useEffect(() => {
    if (fixedClassId || pickedClassId || classes.length === 0) return;
    setPickedClassId(pickDefaultClassId(classes, [classIdFromPathname(pathname), readLastStartedClassId()]));
  }, [fixedClassId, pickedClassId, classes, pathname]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!classId || submitting.current) return;
    submitting.current = true;
    setError(null);
    try {
      const trimmed = topic.trim();
      const result = await start.mutateAsync({
        classId,
        data: retrySessionId
          ? { duration_minutes: Number(duration), session_id: retrySessionId }
          : { duration_minutes: Number(duration), ...(trimmed ? { topic: trimmed } : {}) },
      });
      rememberStartedClassId(classId);
      setRedirecting(true);
      router.push(startedRoomHref(result));
    } catch (e) {
      submitting.current = false;
      const createdSessionId = roomNotOpenSessionId(e);
      if (createdSessionId) setPending({ classId, sessionId: createdSessionId });
      else if (e instanceof ApiError && e.code === "ERR_START_NOW_SESSION_GONE") setPending(null);
      setError(startClassNowErrorMessage(e));
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Dạy ngay</DialogTitle>
        <DialogDescription>
          Mở phòng học trực tiếp ngay bây giờ. Buổi học được thêm vào lịch giảng dạy và học viên của lớp nhận thông báo.
        </DialogDescription>
      </DialogHeader>

      {fixedClassId ? (
        <div className="space-y-1">
          <p className="text-sm font-medium">Lớp</p>
          <p className="text-sm text-muted-foreground">{fixedClassName || "Lớp đang xem"}</p>
        </div>
      ) : (
        <ClassSelectField value={pickedClassId} onChange={setPickedClassId} enabled />
      )}

      <div className="space-y-2">
        <Label htmlFor="start-now-duration">Thời lượng</Label>
        <Select value={duration} onValueChange={setDuration} disabled={busy || !!retrySessionId}>
          <SelectTrigger id="start-now-duration">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {START_NOW_DURATIONS.map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {minutes} phút
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="start-now-topic">Chủ đề (không bắt buộc)</Label>
        <Input
          id="start-now-topic"
          value={topic}
          maxLength={START_NOW_TOPIC_MAX}
          placeholder="Ví dụ: Ôn tập chương 3"
          disabled={busy || !!retrySessionId}
          onChange={(e) => setTopic(e.target.value)}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          Để sau
        </Button>
        <Button type="submit" disabled={!classId} isLoading={busy} loadingText="Đang mở phòng…">
          {retrySessionId ? (
            <>
              <RotateCw className="mr-2 h-4 w-4" aria-hidden="true" />
              Thử mở lại
            </>
          ) : (
            <>
              <Video className="mr-2 h-4 w-4" aria-hidden="true" />
              Bắt đầu và vào phòng
            </>
          )}
        </Button>
      </DialogFooter>
    </form>
  );
}
