"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  useAlertThresholds,
  useRecomputeAlerts,
  useResetAlertThresholds,
  useSaveAlertThresholds,
  useStudentInsightList,
} from "@/hooks/queries/use-student-insights";
import {
  SOURCE_LABEL,
  THRESHOLD_FIELD_LABEL,
  draftFromValues,
  inheritedSource,
  insightErrorMessage,
  thresholdErrorRange,
  validateThresholdDraft,
  valuesFromDraft,
  type ThresholdDraft,
  type ThresholdErrors,
} from "@/lib/student-insight";
import type {
  AlertThresholdsResponse,
  ThresholdField,
  ThresholdScope,
  ThresholdTarget,
} from "@/services/student-insight.service";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useManagedClasses } from "./shared";

type BoolField = Extract<
  ThresholdField,
  "absent_enabled" | "missed_enabled" | "score_drop_enabled" | "inactive_enabled" | "ai_needs_attention_enabled" | "no_parent_enabled"
>;
type NumField = Exclude<ThresholdField, BoolField>;

interface SignalRow {
  id: string;
  title: string;
  desc: string;
  enabled: BoolField;
  /** Ô số kèm chữ trước/sau ("giảm ≥ [20] %"). */
  numbers: { field: NumField; before?: string; after: string; min: number; max: number }[];
}

const SIGNAL_ROWS: SignalRow[] = [
  {
    id: "absent",
    title: "Vắng liên tiếp",
    desc: "Số buổi vắng liền nhau trong các buổi đã điểm danh. Vắng có phép không tính và không làm đứt chuỗi.",
    enabled: "absent_enabled",
    numbers: [{ field: "absent_consecutive", after: "buổi", min: 1, max: 20 }],
  },
  {
    id: "missed",
    title: "Bỏ bài liên tiếp",
    desc: "Số bài tập hết hạn liền nhau mà học viên không nộp. Nộp muộn vẫn tính là đã nộp.",
    enabled: "missed_enabled",
    numbers: [{ field: "missed_consecutive", after: "bài", min: 1, max: 20 }],
  },
  {
    id: "score",
    title: "Điểm tụt",
    desc: "Điểm trung bình các bài chấm gần nhất giảm so với cùng số bài ngay trước đó.",
    enabled: "score_drop_enabled",
    numbers: [
      { field: "score_drop_percent", before: "giảm ≥", after: "%", min: 5, max: 100 },
      { field: "score_window", before: "so sánh", after: "bài gần nhất", min: 2, max: 10 },
    ],
  },
  {
    id: "inactive",
    title: "Lâu không học",
    desc: "Không học bài, không nộp bài, không vào lớp.",
    enabled: "inactive_enabled",
    numbers: [{ field: "inactive_days", after: "ngày", min: 2, max: 60 }],
  },
  {
    id: "ai",
    title: "AI đánh dấu cần chú ý",
    desc: "Bản đánh giá AI gần nhất của học viên ở mức “cần chú ý”.",
    enabled: "ai_needs_attention_enabled",
    numbers: [],
  },
  {
    id: "parent",
    title: "Chưa liên kết phụ huynh",
    desc: "Học viên chưa có tài khoản phụ huynh liên kết.",
    enabled: "no_parent_enabled",
    numbers: [],
  },
];

function fromLabel(res: AlertThresholdsResponse, field: ThresholdField): string {
  if (res.scope === "teacher") return SOURCE_LABEL.default;
  const src = inheritedSource(res, field);
  return src ? SOURCE_LABEL[src] : "cấp trên";
}

function formatValue(v: number | boolean): string {
  return typeof v === "boolean" ? (v ? "bật" : "tắt") : String(v);
}

/** Form ngưỡng của MỘT cấp. Ô trống / công tắc chưa chạm = kế thừa cấp trên; có giá trị = ghi đè. */
export function ThresholdForm({
  data,
  target,
  targetName,
  onDirtyChange,
}: {
  data: AlertThresholdsResponse;
  target: ThresholdTarget;
  targetName: string;
  /** Báo cho màn cha khi form có thay đổi chưa lưu (để hỏi trước khi đổi cấp). */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState<ThresholdDraft>(() => draftFromValues(data.values));
  const [baseline, setBaseline] = useState<ThresholdDraft>(() => draftFromValues(data.values));
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  const [errors, setErrors] = useState<ThresholdErrors>({});
  const [status, setStatus] = useState("");
  const [savedForClass, setSavedForClass] = useState<string | null>(null);
  const save = useSaveAlertThresholds();
  const reset = useResetAlertThresholds();
  const recompute = useRecomputeAlerts();

  const set = <K extends ThresholdField>(field: K, value: ThresholdDraft[K]) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const classId = target.scope === "teacher" ? null : target.classId;
  const hasOverride = Object.values(data.values).some((v) => v !== null && v !== undefined);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clientErrors = validateThresholdDraft(draft);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setStatus("Có giá trị ngoài khoảng cho phép. Kiểm tra các ô được đánh dấu.");
      return;
    }
    setStatus("Đang lưu…");
    save.mutate(
      { target, values: valuesFromDraft(draft) },
      {
        onSuccess: (res) => {
          setDraft(draftFromValues(res.values));
          setBaseline(draftFromValues(res.values));
          setErrors({});
          setSavedForClass(classId);
          setStatus("Đã lưu. Ngưỡng mới áp dụng ở lượt tính cảnh báo kế tiếp (mỗi sáng và sau mỗi buổi học).");
          toast.success("Đã lưu ngưỡng cảnh báo.");
        },
        onError: (error) => {
          const range = thresholdErrorRange(error);
          if (range) setErrors({ [range.field]: `Nhập số nguyên từ ${range.min} đến ${range.max}.` });
          setStatus(insightErrorMessage(error, "Chưa lưu được ngưỡng, vui lòng thử lại."));
        },
      }
    );
  };

  const onReset = () => {
    setStatus("Đang xoá ghi đè…");
    reset.mutate(target, {
      onSuccess: (res) => {
        setDraft(draftFromValues(res.values));
        setBaseline(draftFromValues(res.values));
        setErrors({});
        setSavedForClass(classId);
        setStatus("Đã xoá ghi đè. Cấp này dùng lại giá trị của cấp trên.");
        toast.success("Đã xoá ghi đè.");
      },
      onError: (error) => setStatus(insightErrorMessage(error, "Chưa xoá được ghi đè, vui lòng thử lại.")),
    });
  };

  const onRecompute = () => {
    if (!savedForClass) return;
    setStatus("Đang tính lại cảnh báo của lớp…");
    recompute.mutate(savedForClass, {
      onSuccess: (r) =>
        setStatus(`Đã tính lại: ${r.opened} cảnh báo mới, ${r.updated} cập nhật, ${r.closed} đã đóng.`),
      onError: (error) => setStatus(insightErrorMessage(error, "Chưa tính lại được, vui lòng thử lại.")),
    });
  };

  const resetLabel =
    target.scope === "teacher"
      ? "Khôi phục mặc định"
      : target.scope === "class"
        ? "Xoá ghi đè của lớp này"
        : "Xoá ghi đè của học viên này";

  return (
    <Card className="mt-5 max-w-[960px] px-4 py-1 sm:px-6">
      <form onSubmit={onSubmit} noValidate aria-label={`Ngưỡng cảnh báo: ${targetName}`}>
        {SIGNAL_ROWS.map((row) => {
          const enabledDraft = draft[row.enabled] as boolean | null;
          const enabled = enabledDraft ?? data.inherited[row.enabled];
          const switchId = `th-${row.id}-on`;
          return (
            <div key={row.id} className="grid gap-3 border-b py-4 md:grid-cols-[minmax(220px,1.1fr)_1.4fr] md:gap-6">
              <div>
                <h3 className="text-sm font-semibold">{row.title}</h3>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{row.desc}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Switch
                  id={switchId}
                  checked={enabled}
                  onCheckedChange={(v) => set(row.enabled, v as ThresholdDraft[typeof row.enabled])}
                  aria-label={`Bật tín hiệu: ${row.title}`}
                />
                {enabledDraft === null ? (
                  <span className="text-xs text-muted-foreground">
                    {enabled ? "Bật" : "Tắt"} · kế thừa từ {fromLabel(data, row.enabled)}
                  </span>
                ) : (
                  <span className="text-xs font-medium text-primary-700 dark:text-primary-300">
                    {enabled ? "Bật" : "Tắt"} · ghi đè ({fromLabel(data, row.enabled)}: {formatValue(data.inherited[row.enabled])}){" "}
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={() => set(row.enabled, null as ThresholdDraft[typeof row.enabled])}
                    >
                      Bỏ ghi đè
                    </Button>
                  </span>
                )}
                {row.numbers.map((n) => {
                  const inputId = `th-${n.field}`;
                  const errId = `${inputId}-err`;
                  const value = draft[n.field] as string;
                  const err = errors[n.field];
                  return (
                    <div key={n.field} className="flex w-full flex-wrap items-center gap-2 text-sm">
                      {n.before && <span aria-hidden="true">{n.before}</span>}
                      <Input
                        id={inputId}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        className="h-10 w-[84px]"
                        value={value}
                        placeholder={String(data.inherited[n.field])}
                        aria-label={`${THRESHOLD_FIELD_LABEL[n.field]} (${n.min}–${n.max} ${n.after}), để trống để kế thừa`}
                        aria-invalid={err ? true : undefined}
                        aria-describedby={err ? errId : undefined}
                        onChange={(e) => set(n.field, e.target.value as ThresholdDraft[typeof n.field])}
                      />
                      <span aria-hidden="true">{n.after}</span>
                      {value.trim() === "" ? (
                        <span className="text-xs text-muted-foreground">
                          kế thừa từ {fromLabel(data, n.field)}: {data.inherited[n.field]}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-primary-700 dark:text-primary-300">
                          ghi đè ({fromLabel(data, n.field)}: {data.inherited[n.field]})
                        </span>
                      )}
                      {err && (
                        <p id={errId} className="w-full text-xs text-red-700 dark:text-red-400">
                          {err}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center justify-between gap-2 py-4">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            disabled={!hasOverride || reset.isPending || save.isPending}
          >
            {resetLabel}
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {savedForClass && (
              <Button type="button" variant="outline" size="sm" onClick={onRecompute} isLoading={recompute.isPending}>
                Tính lại ngay
              </Button>
            )}
            <Button type="submit" size="sm" isLoading={save.isPending} disabled={save.isPending || reset.isPending}>
              Lưu
            </Button>
          </div>
        </div>
        <p className="pb-4 text-[13px] text-muted-foreground" role="status" aria-live="polite">
          {status}
        </p>
      </form>
    </Card>
  );
}

/**
 * Màn "Ngưỡng cảnh báo": chọn cấp (Toàn bộ / Lớp / Học viên) rồi sửa. Cấp dưới thắng: Học viên > Lớp > Toàn bộ > Mặc định.
 */
export function ThresholdSettings({
  initialClassId,
  initialStudentId,
}: {
  initialClassId?: string;
  initialStudentId?: string;
}) {
  const [scope, setScope] = useState<ThresholdScope>(
    initialStudentId && initialClassId ? "student" : initialClassId ? "class" : "teacher"
  );
  const [classId, setClassId] = useState(initialClassId ?? "");
  const [studentId, setStudentId] = useState(initialStudentId ?? "");
  const [studentName, setStudentName] = useState("");
  const [studentQ, setStudentQ] = useState("");
  const [dirty, setDirty] = useState(false);
  const debouncedQ = useDebouncedValue(studentQ, 300);
  const { classes, isLoading: classesLoading } = useManagedClasses();
  // Lớp đông hơn 100 học viên: ô tìm gửi `q` lên server thay vì lọc trên 100 dòng đầu.
  const students = useStudentInsightList(
    { class_id: classId, q: debouncedQ.trim() || undefined, sort: "name", order: "asc", page_size: 100 },
    { enabled: scope === "student" && !!classId }
  );

  /** Đổi cấp/lớp/học viên khi form còn thay đổi chưa lưu thì hỏi trước. */
  const confirmDiscard = () =>
    !dirty || window.confirm("Bạn có thay đổi ngưỡng chưa lưu. Bỏ các thay đổi này để chuyển sang cấp khác?");

  const target: ThresholdTarget | null = useMemo(() => {
    if (scope === "teacher") return { scope };
    if (!classId) return null;
    if (scope === "class") return { scope, classId };
    return studentId ? { scope, classId, studentId } : null;
  }, [scope, classId, studentId]);

  const query = useAlertThresholds(target);
  const className = classes.find((c) => c.id === classId)?.name ?? "lớp đã chọn";
  const shownStudentName =
    studentName || students.data?.items.find((s) => s.student.id === studentId)?.student.name || "học viên đã chọn";
  const targetName =
    scope === "teacher" ? "Toàn bộ lớp của bạn" : scope === "class" ? `Lớp ${className}` : `${shownStudentName} (${className})`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium" id="scope-label">
          Áp dụng cho
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          value={scope}
          onValueChange={(v) => v && v !== scope && confirmDiscard() && setScope(v as ThresholdScope)}
          aria-labelledby="scope-label"
          className="gap-0"
        >
          <ToggleGroupItem value="teacher" className="rounded-r-none h-10 px-4 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-950/50 dark:data-[state=on]:text-primary-300">
            Toàn bộ
          </ToggleGroupItem>
          <ToggleGroupItem value="class" className="rounded-none border-l-0 h-10 px-4 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-950/50 dark:data-[state=on]:text-primary-300">
            Lớp
          </ToggleGroupItem>
          <ToggleGroupItem value="student" className="rounded-l-none border-l-0 h-10 px-4 data-[state=on]:bg-primary-50 data-[state=on]:text-primary-700 dark:data-[state=on]:bg-primary-950/50 dark:data-[state=on]:text-primary-300">
            Học viên
          </ToggleGroupItem>
        </ToggleGroup>
        {scope !== "teacher" && (
          <Select
            value={classId}
            onValueChange={(v) => {
              if (v === classId || !confirmDiscard()) return;
              setClassId(v);
              setStudentId("");
              setStudentName("");
              setStudentQ("");
            }}
          >
            <SelectTrigger className="w-full sm:w-[200px]" aria-label="Chọn lớp">
              <SelectValue placeholder={classesLoading ? "Đang tải lớp…" : "Chọn lớp"} />
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {scope === "student" && (
          <>
            <Input
              className="w-full sm:w-[200px]"
              placeholder="Tìm học viên"
              aria-label="Tìm học viên trong lớp"
              value={studentQ}
              disabled={!classId}
              onChange={(e) => setStudentQ(e.target.value)}
            />
            <Select
              value={studentId}
              onValueChange={(v) => {
                if (v === studentId || !confirmDiscard()) return;
                setStudentId(v);
                setStudentName(students.data?.items.find((s) => s.student.id === v)?.student.name ?? "");
              }}
              disabled={!classId}
            >
              <SelectTrigger className="w-full sm:w-[240px]" aria-label="Chọn học viên">
                <SelectValue placeholder={classId ? "Chọn học viên" : "Chọn lớp trước"} />
              </SelectTrigger>
              <SelectContent>
                {(students.data?.items ?? []).length === 0 ? (
                  <p className="px-2 py-1.5 text-sm text-muted-foreground">Không có học viên phù hợp</p>
                ) : (
                  (students.data?.items ?? []).map((s) => (
                    <SelectItem key={s.student.id} value={s.student.id}>
                      {s.student.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </>
        )}
      </div>
      <p className="mt-4 max-w-[760px] rounded-r-lg border-l-[3px] border-primary-600 bg-primary-50 px-3 py-2 text-[13px] text-foreground dark:bg-primary-950/40">
        Thứ tự ưu tiên: <b>Học viên &gt; Lớp &gt; Toàn bộ</b>. Ô để trống nghĩa là dùng giá trị của cấp trên (ghi “kế thừa”).
        Đang sửa: <b>{targetName}</b>.
      </p>

      {!target ? (
        <p className="mt-6 text-sm text-muted-foreground">
          {scope === "class" ? "Chọn một lớp để xem và sửa ngưỡng." : "Chọn lớp và học viên để xem và sửa ngưỡng."}
        </p>
      ) : query.isLoading ? (
        <Skeleton className="mt-5 h-96 w-full max-w-[960px]" />
      ) : query.isError || !query.data ? (
        <div className="mt-6 space-y-3" role="alert">
          <p className="text-sm">{insightErrorMessage(query.error, "Không tải được ngưỡng cảnh báo.")}</p>
          <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : (
        <ThresholdForm
          key={JSON.stringify(target)}
          data={query.data}
          target={target}
          targetName={targetName}
          onDirtyChange={setDirty}
        />
      )}
    </div>
  );
}
