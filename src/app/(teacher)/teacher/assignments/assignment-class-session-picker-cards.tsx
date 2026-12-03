"use client";

import { Loader2, Radio, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QueryState } from "@/components/common/query-state";
import { sessionStatusLabel } from "@/lib/session-status";
import { formatVnDateThenTime } from "@/lib/vn-datetime";
import type { Class } from "@/services/class.service";
import type { LivestreamSession } from "@/services/livestream.service";
import { CLASS_WIDE_SESSION } from "./assignment-class-options";

function PickerButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`w-full rounded-lg border p-3 text-left transition-colors ${
        active ? "border-primary-500 bg-primary-50 dark:bg-primary-500/10" : "hover:bg-muted/50"
      }`}
    >
      {children}
    </button>
  );
}

function PickerCard({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <Card className="flex h-[22rem] flex-col overflow-hidden">
      <CardHeader className="border-b pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 space-y-2 overflow-auto p-3">{children}</CardContent>
    </Card>
  );
}

const Spinner = () => (
  <div className="flex items-center justify-center py-8">
    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
  </div>
);

const Muted = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

interface ClassPickerProps {
  courseId: string;
  classes: Class[];
  loading: boolean;
  /** GET /classes/me lỗi mà chưa có dữ liệu cũ: báo lỗi + Thử lại, không được trông như "chưa có lớp". */
  loadFailed: boolean;
  error: unknown;
  onRetry: () => void;
  /** Lớp trong liên kết (?classId=) không thuộc các lớp quản lý được của khoá. */
  prefillClassMissing: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
}

/** Bước 2: chọn lớp của khoá. Khoá có lớp A và B thì phải chọn lớp trước, không còn đoán lớp qua tên buổi. */
export function AssignmentClassPickerCard(props: ClassPickerProps) {
  const { courseId, classes, loading, selectedId, onSelect } = props;
  return (
    <PickerCard title="2) Lớp học" hint="Bài tập chỉ giao cho học viên của lớp được chọn.">
      {props.prefillClassMissing && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          Bạn không quản lý lớp trong liên kết này (hoặc lớp không thuộc khoá đang chọn). Hãy chọn lớp bên dưới.
        </p>
      )}
      {!courseId ? (
        <Muted>Chọn khoá học để xem lớp.</Muted>
      ) : loading ? (
        <Spinner />
      ) : props.loadFailed ? (
        <QueryState isError error={props.error} onRetry={props.onRetry} className="py-6">
          {null}
        </QueryState>
      ) : classes.length === 0 ? (
        <Muted>Khoá học này chưa có lớp nào bạn quản lý.</Muted>
      ) : (
        classes.map((cls) => (
          <PickerButton key={cls.id} active={selectedId === cls.id} onClick={() => onSelect(cls.id)}>
            <p className="flex items-center gap-2 text-sm font-medium">
              <Users className="h-3.5 w-3.5 text-muted-foreground" />
              {cls.name}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {cls.teacher_role === "assistant" ? "Trợ giảng" : "Giảng viên chính"}
              {typeof cls.student_count === "number" ? ` · ${cls.student_count} học viên` : ""}
            </p>
          </PickerButton>
        ))
      )}
    </PickerCard>
  );
}

interface SessionPickerProps {
  classId: string;
  sessions: LivestreamSession[];
  loading: boolean;
  selected: string;
  onSelect: (value: string) => void;
}

/** Bước 3: chọn buổi của lớp, hoặc "cả lớp" cho bài về nhà / dự án không gắn buổi nào. */
export function AssignmentSessionPickerCard({ classId, sessions, loading, selected, onSelect }: SessionPickerProps) {
  return (
    <PickerCard title="3) Buổi học" hint="Chỉ hiện buổi học trực tiếp của lớp đã chọn.">
      {!classId ? (
        <Muted>Chọn lớp để xem buổi học.</Muted>
      ) : (
        <>
          <PickerButton active={selected === CLASS_WIDE_SESSION} onClick={() => onSelect(CLASS_WIDE_SESSION)}>
            <p className="text-sm font-medium">Không gắn buổi học</p>
            <p className="mt-1 text-xs text-muted-foreground">Bài tập về nhà hoặc dự án cho cả lớp</p>
          </PickerButton>
          {loading ? (
            <Spinner />
          ) : sessions.length === 0 ? (
            <Muted>Lớp này chưa có buổi học trực tiếp nào do bạn phụ trách.</Muted>
          ) : (
            sessions.map((session) => (
              <PickerButton key={session.id} active={selected === session.id} onClick={() => onSelect(session.id)}>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Radio className="h-3.5 w-3.5 text-muted-foreground" />
                  {session.title}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {sessionStatusLabel(session.status, session.scheduled_at)}
                  {session.scheduled_at ? ` · ${formatVnDateThenTime(session.scheduled_at)}` : ""}
                </p>
              </PickerButton>
            ))
          )}
        </>
      )}
    </PickerCard>
  );
}
